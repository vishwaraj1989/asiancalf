const Product = require('../models/Product');

describe('product drafts', () => {
  test('allows draft records to be saved before required listing details are complete', async () => {
    const draft = new Product({ status: 'draft', sku: 'DRAFT-test' });

    await expect(draft.validate()).resolves.toBeUndefined();
  });

  test('still requires name, SKU, and price for published products', async () => {
    const product = new Product({ status: 'published' });

    await expect(product.validate()).rejects.toMatchObject({
      errors: expect.objectContaining({
        name: expect.any(Object),
        sku: expect.any(Object),
        price: expect.any(Object),
      }),
    });
  });
});
