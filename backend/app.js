const express = require('express');
const cors = require('cors');
const { getCatalogService } = require('./services/catalogService');
const { createProductController } = require('./controllers/productController');
const { createSearchController } = require('./controllers/searchController');
const { createBenchmarkController } = require('./controllers/benchmarkController');
const { createProductRoutes } = require('./routes/productRoutes');
const { createSearchRoutes } = require('./routes/searchRoutes');
const { createBenchmarkRoutes } = require('./routes/benchmarkRoutes');

function createApp(options = {}) {
  const app = express();
  const catalog = options.catalog || getCatalogService();

  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      indexedProducts: catalog.indexStats.indexedProducts,
      trieNodes: catalog.indexStats.totalNodes,
      trieBuildTimeMs: catalog.indexStats.trieBuildTimeMs,
    });
  });

  const productController = createProductController(catalog);
  const searchController = createSearchController(catalog);
  const benchmarkController = createBenchmarkController(catalog, options.benchmarkPath);

  app.use('/api', createProductRoutes(productController));
  app.use('/api', createSearchRoutes(searchController));
  app.use('/api', createBenchmarkRoutes(benchmarkController));

  return app;
}

module.exports = { createApp };
