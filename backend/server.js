const { createApp } = require('./app');
const { getCatalogService } = require('./services/catalogService');

const PORT = Number(process.env.PORT) || 5000;

const catalog = getCatalogService();
const app = createApp({ catalog });

app.listen(PORT, '0.0.0.0',() => {
  console.log(
    `SearchSmart backend listening on http://localhost:${PORT} ` +
      `(indexed ${catalog.indexStats.indexedProducts} products across ${catalog.indexStats.totalNodes} Trie nodes in ${catalog.indexStats.trieBuildTimeMs} ms)`
  );
});
