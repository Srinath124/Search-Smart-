const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { Trie } = require('./algorithms/Trie');
const { linearPrefixSearch } = require('./algorithms/linearSearch');
const { generateProducts } = require('./scripts/generateDataset');

const DATASET_SIZES = [1000, 5000, 10000, 20000, 50000];
const TEST_PREFIXES = ['a', 'ap', 'app', 'apple', 'sam', 'samsung', 'iph', 'dell'];
const OUTPUT_PATH = path.join(__dirname, 'data', 'benchmark-results.json');

/**
 * Measures average execution latency (in milliseconds) for a synchronous
 * query function using Node's high-resolution monotonic clock.
 */
function measureAverageLatencyMs(fn, warmupRuns, measuredRuns) {
  for (let i = 0; i < warmupRuns; i += 1) {
    fn();
  }

  const startNs = process.hrtime.bigint();
  let sink = 0;
  for (let i = 0; i < measuredRuns; i += 1) {
    const res = fn();
    sink += res.length;
  }
  const elapsedNs = process.hrtime.bigint() - startNs;

  if (sink < 0) {
    throw new Error('Unreachable guard against dead-code elimination');
  }

  return Number(elapsedNs) / 1e6 / measuredRuns;
}

function runBenchmarkSuite(options = {}) {
  const datasetSizes = options.datasetSizes || DATASET_SIZES;
  const prefixes = options.prefixes || TEST_PREFIXES;
  const saveToDisk = options.saveToDisk !== false;

  // Generate the largest dataset once deterministically and slice prefixes for each size
  // so smaller datasets are exact subsets of larger datasets (matching products.json).
  const maxDatasetSize = Math.max(...datasetSizes);
  const masterCatalog = generateProducts(maxDatasetSize);

  const datasetResults = [];

  for (const size of datasetSizes) {
    const products = masterCatalog.slice(0, size);
    const warmupRuns = size <= 5000 ? 15 : 8;
    const measuredRuns = size <= 5000 ? 100 : size <= 20000 ? 50 : 25;

    // 1. Measure Trie construction time separately from search latency
    const memBefore = process.memoryUsage().heapUsed;
    const buildStartNs = process.hrtime.bigint();
    const trie = new Trie();
    trie.buildFromProducts(products);
    const buildElapsedNs = process.hrtime.bigint() - buildStartNs;
    const memAfter = process.memoryUsage().heapUsed;

    const trieBuildTimeMs = Number(buildElapsedNs) / 1e6;
    const trieStats = trie.getStats();
    const estimatedTrieHeapMb = Number(
      Math.max(0, (memAfter - memBefore) / (1024 * 1024)).toFixed(2)
    );

    const queryComparisons = [];
    let totalLinearAvgMs = 0;
    let totalTrieAvgMs = 0;

    for (const prefix of prefixes) {
      // 2. Verify equivalence before benchmarking
      const trieMatches = trie.searchPrefix(prefix);
      const linearMatches = linearPrefixSearch(products, prefix);

      const trieIds = trieMatches.map((p) => p.id).sort((x, y) => x - y);
      const linearIds = linearMatches.map((p) => p.id).sort((x, y) => x - y);
      assert.deepEqual(
        trieIds,
        linearIds,
        `Equivalence failure at size=${size}, prefix="${prefix}"`
      );

      // 3. Measure Linear Search latency
      const linearAvgMs = measureAverageLatencyMs(
        () => linearPrefixSearch(products, prefix),
        warmupRuns,
        measuredRuns
      );

      // 4. Measure Trie Search latency
      const trieAvgMs = measureAverageLatencyMs(
        () => trie.searchPrefix(prefix),
        warmupRuns,
        measuredRuns
      );

      const safeTrieAvgMs = Math.max(trieAvgMs, 0.0001);
      const speedup = linearAvgMs / safeTrieAvgMs;

      totalLinearAvgMs += linearAvgMs;
      totalTrieAvgMs += trieAvgMs;

      queryComparisons.push({
        prefix,
        matchCount: trieMatches.length,
        linearAvgMs: Number(linearAvgMs.toFixed(5)),
        trieAvgMs: Number(trieAvgMs.toFixed(5)),
        speedup: Number(speedup.toFixed(2)),
      });
    }

    const avgLinearMs = totalLinearAvgMs / prefixes.length;
    const avgTrieMs = totalTrieAvgMs / prefixes.length;
    const overallSpeedup = avgLinearMs / Math.max(avgTrieMs, 0.0001);

    datasetResults.push({
      datasetSize: size,
      measuredIterationsPerQuery: measuredRuns,
      warmupIterations: warmupRuns,
      trieBuildTimeMs: Number(trieBuildTimeMs.toFixed(3)),
      trieTotalNodes: trieStats.totalNodes,
      estimatedTrieHeapMb,
      avgLinearMs: Number(avgLinearMs.toFixed(5)),
      avgTrieMs: Number(avgTrieMs.toFixed(5)),
      overallSpeedup: Number(overallSpeedup.toFixed(2)),
      queries: queryComparisons,
    });
  }

  // Primary summary anchored on the 10,000+ dataset (or the 10,000 tier if present)
  const primaryTier =
    datasetResults.find((d) => d.datasetSize === 10000) ||
    datasetResults[datasetResults.length - 1];

  const report = {
    generatedAt: new Date().toISOString(),
    nodeVersion: process.version,
    platform: `${process.platform} (${process.arch})`,
    prefixesTested: prefixes,
    datasetSizesTested: datasetSizes,
    complexityNotes: {
      trieLookup: 'O(P + K) where P is prefix length and K is matching products',
      trieBuild: 'O(N * L) one-time indexing cost where N is products and L is avg name length',
      linearSearch: 'O(N * L) worst-case per query scanning and normalizing all N product names',
      memoryTradeoff:
        'Trie allocates per-character nodes (Map) and prefix product ID sets, trading extra RAM for fast prefix lookups',
    },
    primarySummary: primaryTier,
    datasets: datasetResults,
  };

  if (saveToDisk) {
    fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
    fs.writeFileSync(OUTPUT_PATH, JSON.stringify(report, null, 2), 'utf8');
  }

  return report;
}

function printReportTable(report) {
  console.log('\n=== SearchSmart Benchmark Report ===');
  console.log(`Generated At : ${report.generatedAt}`);
  console.log(`Runtime      : Node ${report.nodeVersion} on ${report.platform}\n`);

  console.log('--- Dataset Size Scaling Summary ---');
  console.table(
    report.datasets.map((d) => ({
      Products: d.datasetSize,
      'Trie Build (ms)': d.trieBuildTimeMs,
      'Trie Nodes': d.trieTotalNodes,
      'Avg Linear (ms)': d.avgLinearMs,
      'Avg Trie (ms)': d.avgTrieMs,
      'Speedup (x)': d.overallSpeedup,
    }))
  );

  console.log(
    `\n--- Per-Prefix Comparison (${report.primarySummary.datasetSize.toLocaleString()} Products) ---`
  );
  console.table(
    report.primarySummary.queries.map((q) => ({
      Prefix: `"${q.prefix}"`,
      Matches: q.matchCount,
      'Linear Avg (ms)': q.linearAvgMs,
      'Trie Avg (ms)': q.trieAvgMs,
      'Speedup (x)': q.speedup,
    }))
  );

  console.log(`Saved benchmark JSON -> ${OUTPUT_PATH}\n`);
}

if (require.main === module) {
  const report = runBenchmarkSuite();
  printReportTable(report);
}

module.exports = {
  OUTPUT_PATH,
  runBenchmarkSuite,
};
