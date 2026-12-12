const express = require('express');

function createBenchmarkRoutes(benchmarkController) {
  const router = express.Router();

  router.get('/benchmark', benchmarkController.getBenchmark);
  router.get('/benchmark/compare', benchmarkController.compareAlgorithms);
  router.post('/benchmark/compare', benchmarkController.compareAlgorithms);

  return router;
}

module.exports = { createBenchmarkRoutes };
