const express = require('express');

function createBenchmarkRoutes(benchmarkController) {
  const router = express.Router();

  router.get('/benchmark', benchmarkController.getBenchmark);

  return router;
}

module.exports = { createBenchmarkRoutes };
