const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { Trie } = require('./algorithms/Trie');
const {
  linearPrefixSearch,
  linearCategorySearch,
  linearTypoSearch,
} = require('./algorithms/linearSearch');
const { generateProducts } = require('./scripts/generateDataset');

const DATASET_SIZES = [1000, 5000, 10000, 20000, 50000];
const TEST_PREFIXES = ['a', 'ap', 'app', 'apple', 'sam', 'samsung', 'iph', 'dell'];
const CATEGORY_TEST_PREFIXES = ['electronics', 'elect', 'fashion', 'fash', 'smartphones', 'laptops'];
const TYPO_TEST_PREFIXES = ['sumsung', 'applr', 'samsng', 'appple'];
const OUTPUT_PATH = path.join(__dirname, 'data', 'benchmark-results.json');

/**
 * Measures average execution latency (in milliseconds and nanoseconds) for a
 * synchronous query function using Node's high-resolution monotonic clock.
 */
function measureAverageLatency(fn, warmupRuns, measuredRuns) {
  for (let i = 0; i < warmupRuns; i += 1) {
    fn();
  }

  const startNs = process.hrtime.bigint();
  let sink = 0;
  for (let i = 0; i < measuredRuns; i += 1) {
    const res = fn();
    sink += Array.isArray(res) ? res.length : res.totalMatches || 0;
  }
  const elapsedNs = process.hrtime.bigint() - startNs;

  if (sink < 0) {
    throw new Error('Unreachable guard against dead-code elimination');
  }

  const avgNs = Number(elapsedNs) / measuredRuns;
  return {
    avgMs: avgNs / 1e6,
    avgNs,
    totalNs: elapsedNs,
  };
}

/**
 * Computes exact speedup ratio safely without dividing by zero.
 */
function computeSpeedupSummary(avgLinearMs, avgTrieMs) {
  if (avgLinearMs <= 0 && avgTrieMs <= 0) {
    return {
      speedup: 1,
      fasterAlgorithm: 'tie',
      summary: 'Trie Search and Linear Search completed in negligible measurable time.',
    };
  }

  if (avgTrieMs <= 0) {
    return {
      speedup: null,
      fasterAlgorithm: 'trie',
      summary: 'Trie Search completed below measurable timer resolution while Linear Search took longer.',
    };
  }

  if (avgLinearMs <= 0) {
    return {
      speedup: 0,
      fasterAlgorithm: 'linear',
      summary: 'Linear Search completed below measurable timer resolution.',
    };
  }

  const ratio = avgLinearMs / avgTrieMs;
  const rounded = Number(ratio.toFixed(2));

  if (ratio >= 1.05) {
    return {
      speedup: rounded,
      fasterAlgorithm: 'trie',
      summary: `Trie is ${rounded}x faster than Linear Search.`,
    };
  }

  if (ratio <= 0.95) {
    const linearFasterBy = Number((avgTrieMs / avgLinearMs).toFixed(2));
    return {
      speedup: rounded,
      fasterAlgorithm: 'linear',
      summary: `Linear Search is ${linearFasterBy}x faster than Trie Search on this run.`,
    };
  }

  return {
    speedup: rounded,
    fasterAlgorithm: 'tie',
    summary: `Trie Search and Linear Search performed similarly (${rounded}x).`,
  };
}

/**
 * Runs a paired exact-prefix benchmark on an already-loaded product catalog and Trie.
 * Used by the live API comparison indicator so speedup is always computed from
 * identical datasets, identical prefixes, warmup runs, and repeated iterations.
 */
function runLiveComparisonBenchmark(products, trie, options = {}) {
  const prefixes = Array.isArray(options.prefixes) && options.prefixes.length > 0
    ? options.prefixes
    : TEST_PREFIXES;
  const warmupIterations = options.warmupIterations ?? 5;
  const measuredIterationsPerQuery = options.measuredIterationsPerQuery ?? 30;

  let totalLinearNs = 0;
  let totalTrieNs = 0;
  let equivalenceVerified = true;
  const queries = [];

  for (const prefix of prefixes) {
    const trieMatches = trie.searchPrefix(prefix);
    const linearMatches = linearPrefixSearch(products, prefix);

    const trieIds = trieMatches.map((p) => p.id).sort((x, y) => x - y);
    const linearIds = linearMatches.map((p) => p.id).sort((x, y) => x - y);
    const isEquivalent =
      trieIds.length === linearIds.length &&
      trieIds.every((id, idx) => id === linearIds[idx]);

    if (!isEquivalent) {
      equivalenceVerified = false;
    }

    const linearTiming = measureAverageLatency(
      () => linearPrefixSearch(products, prefix),
      warmupIterations,
      measuredIterationsPerQuery
    );

    const trieTiming = measureAverageLatency(
      () => trie.searchPrefix(prefix),
      warmupIterations,
      measuredIterationsPerQuery
    );

    totalLinearNs += linearTiming.avgNs;
    totalTrieNs += trieTiming.avgNs;

    const querySpeedup = computeSpeedupSummary(linearTiming.avgMs, trieTiming.avgMs);

    queries.push({
      prefix,
      matchCount: trieMatches.length,
      linearAvgMs: Number(linearTiming.avgMs.toFixed(5)),
      trieAvgMs: Number(trieTiming.avgMs.toFixed(5)),
      speedup: querySpeedup.speedup,
    });
  }

  const avgLinearMs = totalLinearNs / prefixes.length / 1e6;
  const avgTrieMs = totalTrieNs / prefixes.length / 1e6;
  const comparison = computeSpeedupSummary(avgLinearMs, avgTrieMs);

  return {
    datasetSize: products.length,
    prefixesTested: prefixes,
    warmupIterations,
    measuredIterationsPerQuery,
    avgLinearMs: Number(avgLinearMs.toFixed(5)),
    avgTrieMs: Number(avgTrieMs.toFixed(5)),
    speedup: comparison.speedup,
    fasterAlgorithm: comparison.fasterAlgorithm,
    comparisonSummary: comparison.summary,
    equivalenceVerified,
    measuredAt: new Date().toISOString(),
    queries,
  };
}

function runBenchmarkSuite(options = {}) {
  const datasetSizes = options.datasetSizes || DATASET_SIZES;
  const prefixes = options.prefixes || TEST_PREFIXES;
  const typoPrefixes = options.typoPrefixes || TYPO_TEST_PREFIXES;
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
    let totalRankedTrieAvgMs = 0;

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

      // 3. Measure Linear Search latency (exact prefix)
      const linearAvgMs = measureAverageLatency(
        () => linearPrefixSearch(products, prefix),
        warmupRuns,
        measuredRuns
      ).avgMs;

      // 4. Measure raw Trie Search latency (exact prefix, without ranking overhead)
      const trieAvgMs = measureAverageLatency(
        () => trie.searchPrefix(prefix),
        warmupRuns,
        measuredRuns
      ).avgMs;

      // 5. Separately measure Trie + Frequency Ranking overhead
      const rankedTrieAvgMs = measureAverageLatency(
        () =>
          trie.searchPrefixWithMeta(prefix, 8, {
            rank: true,
            allowTypoTolerance: false,
          }),
        warmupRuns,
        measuredRuns
      ).avgMs;

      const speedupSummary = computeSpeedupSummary(linearAvgMs, trieAvgMs);

      totalLinearAvgMs += linearAvgMs;
      totalTrieAvgMs += trieAvgMs;
      totalRankedTrieAvgMs += rankedTrieAvgMs;

      queryComparisons.push({
        prefix,
        matchCount: trieMatches.length,
        linearAvgMs: Number(linearAvgMs.toFixed(5)),
        trieAvgMs: Number(trieAvgMs.toFixed(5)),
        rankedTrieAvgMs: Number(rankedTrieAvgMs.toFixed(5)),
        rankingOverheadMs: Number(Math.max(0, rankedTrieAvgMs - trieAvgMs).toFixed(5)),
        speedup: speedupSummary.speedup,
      });
    }

    // 6. Measure Category Search separately from exact prefix search
    const categoryComparisons = [];
    let totalLinearCategoryMs = 0;
    let totalTrieCategoryMs = 0;
    const categoryPrefixes = options.categoryPrefixes || CATEGORY_TEST_PREFIXES;

    for (const catPrefix of categoryPrefixes) {
      const trieCatMatches = trie.searchCategory(catPrefix);
      const linearCatMatches = linearCategorySearch(products, catPrefix);

      const trieCatIds = trieCatMatches.map((p) => p.id).sort((x, y) => x - y);
      const linearCatIds = linearCatMatches.map((p) => p.id).sort((x, y) => x - y);
      assert.deepEqual(
        trieCatIds,
        linearCatIds,
        `Category equivalence failure at size=${size}, prefix="${catPrefix}"`
      );

      const linearCatMs = measureAverageLatency(
        () => linearCategorySearch(products, catPrefix),
        warmupRuns,
        measuredRuns
      ).avgMs;

      const trieCatMs = measureAverageLatency(
        () => trie.searchCategory(catPrefix),
        warmupRuns,
        measuredRuns
      ).avgMs;

      totalLinearCategoryMs += linearCatMs;
      totalTrieCategoryMs += trieCatMs;

      const catSpeedupSummary = computeSpeedupSummary(linearCatMs, trieCatMs);
      categoryComparisons.push({
        prefix: catPrefix,
        matchCount: trieCatMatches.length,
        linearAvgMs: Number(linearCatMs.toFixed(5)),
        trieAvgMs: Number(trieCatMs.toFixed(5)),
        speedup: catSpeedupSummary.speedup,
      });
    }

    // 7. Measure Typo-Tolerance (edit distance <= 1) separately from exact prefix search
    const typoComparisons = [];
    let totalLinearTypoMs = 0;
    let totalTrieTypoMs = 0;
    const typoWarmupRuns = Math.max(3, Math.floor(warmupRuns / 2));
    const typoMeasuredRuns = Math.max(10, Math.floor(measuredRuns / 2));

    for (const typoPrefix of typoPrefixes) {
      const trieTypoMatches = trie.searchPrefixWithTypo(typoPrefix);
      const linearTypoMatches = linearTypoSearch(products, typoPrefix);

      const trieTypoIds = trieTypoMatches.map((p) => p.id).sort((x, y) => x - y);
      const linearTypoIds = linearTypoMatches.map((p) => p.id).sort((x, y) => x - y);
      assert.deepEqual(
        trieTypoIds,
        linearTypoIds,
        `Typo equivalence failure at size=${size}, prefix="${typoPrefix}"`
      );

      const linearTypoMs = measureAverageLatency(
        () => linearTypoSearch(products, typoPrefix),
        typoWarmupRuns,
        typoMeasuredRuns
      ).avgMs;

      const trieTypoMs = measureAverageLatency(
        () => trie.searchPrefixWithTypo(typoPrefix),
        typoWarmupRuns,
        typoMeasuredRuns
      ).avgMs;

      totalLinearTypoMs += linearTypoMs;
      totalTrieTypoMs += trieTypoMs;

      const typoSpeedupSummary = computeSpeedupSummary(linearTypoMs, trieTypoMs);
      typoComparisons.push({
        prefix: typoPrefix,
        matchCount: trieTypoMatches.length,
        linearAvgMs: Number(linearTypoMs.toFixed(5)),
        trieAvgMs: Number(trieTypoMs.toFixed(5)),
        speedup: typoSpeedupSummary.speedup,
      });
    }

    const avgLinearMs = totalLinearAvgMs / prefixes.length;
    const avgTrieMs = totalTrieAvgMs / prefixes.length;
    const avgRankedTrieMs = totalRankedTrieAvgMs / prefixes.length;
    const overallComparison = computeSpeedupSummary(avgLinearMs, avgTrieMs);

    const avgLinearCategoryMs = totalLinearCategoryMs / categoryPrefixes.length;
    const avgTrieCategoryMs = totalTrieCategoryMs / categoryPrefixes.length;
    const categoryComparisonSummary = computeSpeedupSummary(
      avgLinearCategoryMs,
      avgTrieCategoryMs
    );

    const avgLinearTypoMs = totalLinearTypoMs / typoPrefixes.length;
    const avgTrieTypoMs = totalTrieTypoMs / typoPrefixes.length;
    const typoComparisonSummary = computeSpeedupSummary(avgLinearTypoMs, avgTrieTypoMs);

    datasetResults.push({
      datasetSize: size,
      measuredIterationsPerQuery: measuredRuns,
      warmupIterations: warmupRuns,
      trieBuildTimeMs: Number(trieBuildTimeMs.toFixed(3)),
      trieTotalNodes: trieStats.totalNodes,
      estimatedTrieHeapMb,
      avgLinearMs: Number(avgLinearMs.toFixed(5)),
      avgTrieMs: Number(avgTrieMs.toFixed(5)),
      avgRankedTrieMs: Number(avgRankedTrieMs.toFixed(5)),
      avgRankingOverheadMs: Number(Math.max(0, avgRankedTrieMs - avgTrieMs).toFixed(5)),
      overallSpeedup: overallComparison.speedup,
      queries: queryComparisons,
      categoryBenchmark: {
        prefixesTested: categoryPrefixes,
        measuredIterationsPerQuery: measuredRuns,
        avgLinearMs: Number(avgLinearCategoryMs.toFixed(5)),
        avgTrieMs: Number(avgTrieCategoryMs.toFixed(5)),
        overallSpeedup: categoryComparisonSummary.speedup,
        queries: categoryComparisons,
      },
      typoBenchmark: {
        prefixesTested: typoPrefixes,
        measuredIterationsPerQuery: typoMeasuredRuns,
        avgLinearMs: Number(avgLinearTypoMs.toFixed(5)),
        avgTrieMs: Number(avgTrieTypoMs.toFixed(5)),
        overallSpeedup: typoComparisonSummary.speedup,
        queries: typoComparisons,
      },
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
    typoPrefixesTested: typoPrefixes,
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

  console.log('--- Dataset Size Scaling Summary (Exact Prefix) ---');
  console.table(
    report.datasets.map((d) => ({
      Products: d.datasetSize,
      'Trie Build (ms)': d.trieBuildTimeMs,
      'Trie Nodes': d.trieTotalNodes,
      'Avg Linear (ms)': d.avgLinearMs,
      'Avg Trie (ms)': d.avgTrieMs,
      'Ranking Overhead (ms)': d.avgRankingOverheadMs,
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
      'Ranked Trie (ms)': q.rankedTrieAvgMs,
      'Speedup (x)': q.speedup,
    }))
  );

  if (report.primarySummary.categoryBenchmark) {
    console.log(
      `\n--- Category Prefix Comparison (${report.primarySummary.datasetSize.toLocaleString()} Products) ---`
    );
    console.table(
      report.primarySummary.categoryBenchmark.queries.map((q) => ({
        CategoryQuery: `"${q.prefix}"`,
        Matches: q.matchCount,
        'Linear Avg (ms)': q.linearAvgMs,
        'Trie Avg (ms)': q.trieAvgMs,
        'Speedup (x)': q.speedup,
      }))
    );
  }

  if (report.primarySummary.typoBenchmark) {
    console.log(
      `\n--- Typo-Tolerance Comparison (Edit Distance <= 1, ${report.primarySummary.datasetSize.toLocaleString()} Products) ---`
    );
    console.table(
      report.primarySummary.typoBenchmark.queries.map((q) => ({
        Query: `"${q.prefix}"`,
        Matches: q.matchCount,
        'Linear Typo (ms)': q.linearAvgMs,
        'Trie Typo (ms)': q.trieAvgMs,
        'Speedup (x)': q.speedup,
      }))
    );
  }

  console.log(`Saved benchmark JSON -> ${OUTPUT_PATH}\n`);
}

if (require.main === module) {
  const report = runBenchmarkSuite();
  printReportTable(report);
}

module.exports = {
  OUTPUT_PATH,
  TEST_PREFIXES,
  CATEGORY_TEST_PREFIXES,
  TYPO_TEST_PREFIXES,
  runBenchmarkSuite,
  runLiveComparisonBenchmark,
  computeSpeedupSummary,
};
