const express = require('express');

function createProductRoutes(productController) {
  const router = express.Router();

  router.get('/products', productController.getProducts);
  router.get('/products/:id', productController.getProductById);
  router.post('/products/:id/select', productController.selectProduct);
  router.get('/categories', productController.getCategories);

  return router;
}

module.exports = { createProductRoutes };
