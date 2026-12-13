const express = require('express');

function createSearchRoutes(searchController) {
  const router = express.Router();

  router.get('/search/trie', searchController.searchByTrie);
  router.get('/search/linear', searchController.searchByLinear);

  return router;
}

module.exports = { createSearchRoutes };
