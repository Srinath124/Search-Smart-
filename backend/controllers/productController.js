/**
 * Factory creating product-browsing route handlers bound to a catalog service.
 */
function createProductController(catalog) {
  function getProducts(req, res) {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 24));
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const aisle = typeof req.query.aisle === 'string' ? req.query.aisle.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'default';
    const prefix = typeof req.query.prefix === 'string' ? req.query.prefix.trim() : '';

    let filtered = prefix
      ? catalog.trie.searchPrefixWithMeta(prefix, undefined, { rank: sort === 'default' }).results
      : catalog.products;

    if (category && category.toLowerCase() !== 'all') {
      const targetCat = category.toLowerCase();
      filtered = filtered.filter((p) => p.category.toLowerCase() === targetCat);
    }

    if (department && department.toLowerCase() !== 'all') {
      const targetDept = department.toLowerCase();
      filtered = filtered.filter(
        (p) => (catalog.categoryDepartments[p.category] || '').toLowerCase() === targetDept
      );
    }

    if (aisle && aisle.toLowerCase() !== 'all') {
      const targetAisle = aisle.toLowerCase();
      filtered = filtered.filter(
        (p) => (catalog.categoryAisles[p.category] || '').toLowerCase() === targetAisle
      );
    }

    if (sort !== 'default') {
      filtered = [...filtered];
      if (sort === 'price_asc') {
        filtered.sort((a, b) => a.price - b.price);
      } else if (sort === 'price_desc') {
        filtered.sort((a, b) => b.price - a.price);
      } else if (sort === 'rating_desc') {
        filtered.sort((a, b) => b.rating - a.rating);
      } else if (sort === 'discount_desc') {
        filtered.sort((a, b) => (b.discount || 0) - (a.discount || 0));
      }
    }

    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * limit;
    const items = filtered.slice(startIdx, startIdx + limit);

    res.json({
      products: items,
      pagination: {
        page: safePage,
        limit,
        totalItems,
        totalPages,
      },
      filters: {
        category: category || 'All',
        department: department || 'All',
        aisle: aisle || 'All',
        sort,
        prefix,
      },
    });
  }

  function getProductById(req, res) {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid product ID' });
    }

    const product = catalog.productsById.get(id);
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    return res.json({
      product: {
        ...product,
        frequency: catalog.getFrequency(id),
      },
    });
  }

  function selectProduct(req, res) {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid product ID' });
    }

    if (!catalog.productsById.has(id)) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const frequency = catalog.updateFrequency(id, 1);
    return res.json({
      productId: id,
      frequency,
      persisted: false,
      note: 'Frequencies are stored in memory and reset when the backend restarts.',
    });
  }

  function getCategories(req, res) {
    res.json({
      aisles: catalog.aisles,
      departments: catalog.departments,
      categories: catalog.categories,
      totalProducts: catalog.products.length,
    });
  }

  return {
    getProducts,
    getProductById,
    selectProduct,
    getCategories,
  };
}

module.exports = { createProductController };
