import { apiUrl, mediaUrl } from '../utils/api';
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, IconButton, MenuItem, Paper, Snackbar, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import { useCallback, useEffect, useRef, useState } from 'react';
import PageMessage from './PageMessage';
import { useAuth } from '../context/AuthContext';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useCategories } from '../hooks/useCategories';
import { categoryAssignmentPayload, categoryIdForProduct } from '../utils/categoryProducts';
import CategoryHierarchyFields from '../components/CategoryHierarchyFields';
import { categorySelectionForProduct } from '../utils/categoryTaxonomy';

const initialForm = { name: '', sku: '', price: '', salePrice: '', stock: '', brand: '', marketplaceUrls: [''], description: '', categoryId: '', department: '', productCategory: '', subcategory: '' };
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export default function AdminProducts() {
  const { id: routeProductId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { token } = useAuth();
  const { categories, loading: categoriesLoading, error: categoriesError } = useCategories({ includeInactive: true });
  const frontImageInput = useRef(null), additionalImagesInput = useRef(null), videoInput = useRef(null);
  const [form, setForm] = useState(initialForm), [frontImage, setFrontImage] = useState(null), [additionalImages, setAdditionalImages] = useState([]), [video, setVideo] = useState(null), [editingProduct, setEditingProduct] = useState(null), [products, setProducts] = useState([]), [toast, setToast] = useState(''), [error, setError] = useState(''), [saving, setSaving] = useState(false), [listingSearch, setListingSearch] = useState(''), [listingStatus, setListingStatus] = useState(''), [loadingProducts, setLoadingProducts] = useState(true);
  const [categoryAssignments, setCategoryAssignments] = useState({});
  const links = Array.isArray(form.marketplaceUrls) ? form.marketplaceUrls : [''];
  const loadProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const response = await fetch(apiUrl('/api/products/admin'), { headers: { Authorization: `Bearer ${token}` } });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || 'Products could not be loaded.');
      setProducts(body.data.products || []);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoadingProducts(false);
    }
  }, [token]);
  const moveHomepageProduct = async (product, direction) => {
    const ordered = [...products]
      .map((item, index) => ({
        item,
        originalIndex: index,
        order: Number(item.homePageOrder) || Number.MAX_SAFE_INTEGER,
      }))
      .sort((left, right) => left.order - right.order || left.originalIndex - right.originalIndex);
    const currentIndex = ordered.findIndex(({ item }) => item._id === product._id);
    const targetIndex = currentIndex + direction;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= ordered.length) return;
    const itemAtTarget = ordered[targetIndex].item;
    setError('');
    try {
      await Promise.all([
        [product, targetIndex + 1],
        [itemAtTarget, currentIndex + 1],
      ].map(([item, order]) => fetch(apiUrl(`/api/products/${item._id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ homePageOrder: order }),
      }).then(async (response) => {
        const body = await response.json();
        if (!response.ok || !body.success) throw new Error(body.message || 'Homepage position could not be saved.');
      })));
      setToast(`Homepage position updated for “${product.name}”.`);
      await loadProducts();
    } catch (moveError) { setError(moveError.message); }
  };
  const saveHomepagePosition = async (product, value) => {
    const position = Number(value);
    if (!Number.isInteger(position) || position < 1) {
      setError('Homepage position must be a whole number starting at 1.');
      return;
    }
    setError('');
    try {
      const response = await fetch(apiUrl(`/api/products/${product._id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ homePageOrder: position }),
      });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || 'Homepage position could not be saved.');
      setToast(`“${product.name}” is now homepage position ${position}.`);
      await loadProducts();
    } catch (positionError) { setError(positionError.message); }
  };
  useEffect(() => { loadProducts(); }, [loadProducts]);
  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const updateLinks = (next) => setForm((current) => ({ ...current, marketplaceUrls: next }));
  const savedImages = [...new Set([editingProduct?.primaryImage, ...(editingProduct?.images || [])].filter(Boolean))];
  const categoryAssignmentFor = (product) => categoryAssignments[product._id] ?? categoryIdForProduct(product);
  const saveCategoryAssignment = async (product) => {
    const categoryId = categoryAssignmentFor(product);
    if (!categoryId) { setError('Select a category before saving the assignment.'); return; }
    setError('');
    try {
      const response = await fetch(apiUrl(`/api/products/${product._id}`), { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(categoryAssignmentPayload(categoryId)) });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || 'Category assignment could not be saved.');
      const assignedCategory = categories.find((item) => item._id === categoryId);
      setProducts((current) => current.map((item) => item._id === product._id ? { ...item, category: assignedCategory || item.category } : item));
      if (editingProduct?._id === product._id) {
        setEditingProduct((current) => ({ ...current, category: assignedCategory || current.category }));
        setForm((current) => ({ ...current, categoryId }));
      }
      setToast(`Category assigned to “${product.name}”.`);
    } catch (assignmentError) { setError(assignmentError.message); }
  };
  const resetForm = () => { setForm(initialForm); setFrontImage(null); setAdditionalImages([]); setVideo(null); setEditingProduct(null); };
  const beginEdit = useCallback((product) => { setEditingProduct(product); setForm({ name: product.name || '', sku: product.sku?.startsWith('DRAFT-') ? '' : product.sku || '', price: product.price ?? '', salePrice: product.salePrice ?? '', stock: product.stock ?? '', brand: product.brand || '', marketplaceUrls: product.marketplaceUrls?.length ? product.marketplaceUrls : [product.marketplaceUrl || ''], description: product.description || '', ...categorySelectionForProduct(product, categories) }); setFrontImage(null); setAdditionalImages([]); setVideo(null); setError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }, [categories]);
  useEffect(() => {
    if (!routeProductId || categoriesLoading) return;
    const product = products.find((item) => item._id === routeProductId);
    if (product && editingProduct?._id !== product._id) beginEdit(product);
  }, [routeProductId, products, editingProduct, beginEdit, categoriesLoading]);
  const deleteProduct = async (product) => { if (!window.confirm(`Delete “${product.name}” and all uploaded media?`)) return; setError(''); try { const r = await fetch(apiUrl(`/api/products/${product._id}`), { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }); const b = await r.json(); if (!r.ok || !b.success) throw new Error(b.message || 'Product could not be deleted.'); setToast(`“${product.name}” was deleted successfully.`); loadProducts(); } catch (err) { setError(err.message); } };
  const selectFrontImage = (event) => { const file = event.target.files?.[0] || null; if (file && file.size > MAX_IMAGE_BYTES) { setError('Each image must be 5 MB or smaller.'); event.target.value = ''; return; } if (file && savedImages.length + additionalImages.length + (frontImage ? 0 : 1) > 5) { setError('A product can have a maximum of 5 images.'); event.target.value = ''; return; } setError(''); setFrontImage(file); };
  const selectAdditionalImages = (event) => { const next = Array.from(event.target.files || []); if (next.some((file) => file.size > MAX_IMAGE_BYTES)) { setError('Each image must be 5 MB or smaller.'); event.target.value = ''; return; } setAdditionalImages((current) => { const combined = [...current, ...next]; if (combined.length > 4 || savedImages.length + (frontImage ? 1 : 0) + combined.length > 5) { setError('A product can have a maximum of 5 images.'); return current; } setError(''); return combined; }); event.target.value = ''; };
  const saveProduct = async (event, asDraft = false) => {
    event?.preventDefault();
    setError('');
    setToast('');
    if (!asDraft && !editingProduct && !frontImage) return setError('Please select a front image.');
    if (!frontImage && additionalImages.length) return setError('Please select a front image before adding additional images.');
    setSaving(true);
    try {
      const { categoryId, ...formFields } = form;
      const payload = {
        ...formFields,
        ...(categoryId ? { category: categoryId } : {}),
        marketplaceUrls: links.map((url) => url.trim()).filter(Boolean),
        price: form.price === '' ? undefined : Number(form.price),
        salePrice: form.salePrice ? Number(form.salePrice) : undefined,
        stock: form.stock === '' ? undefined : Number(form.stock),
        status: asDraft ? 'draft' : 'published',
      };
      const response = await fetch(apiUrl(editingProduct ? `/api/products/${editingProduct._id}` : '/api/products'), {
        method: editingProduct ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.message || 'Product could not be saved.');
      if (frontImage) {
        const data = new FormData();
        [frontImage, ...additionalImages].forEach((file) => data.append('images', file));
        data.append('primaryImageIndex', '0');
        const imageResponse = await fetch(apiUrl(`/api/products/${body.data._id}/images`), {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: data,
        });
        const imageBody = await imageResponse.json();
        if (!imageResponse.ok || !imageBody.success) throw new Error(imageBody.message || 'Product was saved, but images could not be uploaded.');
      }
      if (video) {
        const data = new FormData();
        data.append('video', video);
        const videoResponse = await fetch(apiUrl(`/api/products/${body.data._id}/video`), {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: data,
        });
        const videoBody = await videoResponse.json();
        if (!videoResponse.ok || !videoBody.success) throw new Error(videoBody.message || 'Product was saved, but video could not be uploaded.');
      }
      setToast(asDraft ? 'Listing saved as draft.' : editingProduct ? 'Product published successfully.' : 'Product created successfully.');
      resetForm();
      if (event?.target?.reset) event.target.reset();
      navigate('/admin/products');
      await loadProducts();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };
  const submit = (event) => saveProduct(event);
  const isListingPage = !routeProductId && location.pathname === '/admin/products';
  const visibleProducts = products.filter((product) => {
    const matchesSearch = `${product.name || ''} ${product.sku || ''}`.toLowerCase().includes(listingSearch.toLowerCase());
    const status = product.status || 'published';
    return matchesSearch && (!listingStatus || status === listingStatus);
  });
  const displayDate = (value) => value ? new Date(value).toLocaleString() : '—';
  if (isListingPage) {
    return <Box className="page-container" sx={{ py: { xs: 2, md: 4 } }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 3, flexWrap: 'wrap' }}>
        <Box><Typography variant="h4" component="h1">Listing Creation</Typography><Typography color="text.secondary">Manage product listings and continue saved drafts.</Typography></Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => { resetForm(); navigate('/admin/products/add'); }}>Add New Listing</Button>
      </Box>
      <Paper sx={{ p: { xs: 1, md: 2 } }}>
        <Box sx={{ display: 'flex', gap: 1.5, mb: 2, flexWrap: 'wrap' }}>
          <TextField size="small" label="Search by product or SKU" value={listingSearch} onChange={(event) => setListingSearch(event.target.value)} />
          <TextField select size="small" label="Status" value={listingStatus} onChange={(event) => setListingStatus(event.target.value)} sx={{ minWidth: 150 }}>
            <MenuItem value="">All statuses</MenuItem><MenuItem value="draft">Draft</MenuItem><MenuItem value="published">Published</MenuItem>
          </TextField>
        </Box>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {loadingProducts ? <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress /></Box> : <TableContainer sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: 720 }}>
            <TableHead><TableRow><TableCell>Product Detail</TableCell><TableCell>Status</TableCell><TableCell>Created On</TableCell><TableCell>Updated On</TableCell><TableCell>Listing Improvement</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
            <TableBody>{visibleProducts.map((product) => {
              const isDraft = product.status === 'draft';
              const image = product.primaryImage || product.images?.[0];
              return <TableRow key={product._id} hover>
                <TableCell><Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  {image ? <Box component="img" src={mediaUrl(image)} alt="" sx={{ width: 42, height: 42, objectFit: 'cover', bgcolor: '#f5f5f5' }} /> : <Box sx={{ width: 42, height: 42, bgcolor: '#f1f3f5' }} />}
                  <Box><Typography fontWeight={600}>{product.name || 'Untitled listing'}</Typography><Typography variant="caption" color="text.secondary">SKU: {product.sku && !product.sku.startsWith('DRAFT-') ? product.sku : 'Not added'}</Typography></Box>
                </Box></TableCell>
                <TableCell><Chip size="small" label={isDraft ? 'Draft' : 'Published'} color={isDraft ? 'default' : 'success'} variant={isDraft ? 'outlined' : 'filled'} /></TableCell>
                <TableCell>{displayDate(product.createdAt)}</TableCell><TableCell>{displayDate(product.updatedAt)}</TableCell>
                <TableCell>{isDraft ? 'Complete listing details' : 'Listing is live'}</TableCell>
                <TableCell align="right"><Button size="small" onClick={() => navigate(`/admin/products/edit/${product._id}`)}>{isDraft ? 'Continue' : 'Edit'}</Button></TableCell>
              </TableRow>;
            })}</TableBody>
          </Table>
          {!visibleProducts.length && <Typography color="text.secondary" align="center" sx={{ py: 5 }}>No listings match your search.</Typography>}
        </TableContainer>}
      </Paper>
      <Snackbar open={Boolean(toast)} autoHideDuration={3500} onClose={(_, reason) => { if (reason !== 'clickaway') setToast(''); }} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}><Alert onClose={() => setToast('')} severity="success" variant="filled" sx={{ width: '100%' }}>{toast}</Alert></Snackbar>
    </Box>;
  }
  const previewImage = (index) => {
    const entries = [
      ...(frontImage ? [{ file: frontImage, remove: () => setFrontImage(null) }] : []),
      ...savedImages.map((url) => ({ url })),
      ...additionalImages.map((file, fileIndex) => ({ file, remove: () => setAdditionalImages((current) => current.filter((_, i) => i !== fileIndex)) })),
    ];
    const entry = entries[index];
    const label = index === 0 ? '1. Front image' : `${index + 1}. Image`;
    const pick = () => (entries.length === 0 && index === 0 ? frontImageInput.current : additionalImagesInput.current)?.click();
    return <Box key={label} className={`upload-preview ${index === 0 ? 'front-preview' : ''} ${entry ? '' : 'empty-preview'}`}>
      {entry ? <>{entry.remove && <IconButton className="remove-preview-image" size="small" aria-label={`Remove ${label}`} onClick={entry.remove}><CloseIcon fontSize="small" /></IconButton>}<img src={entry.file ? URL.createObjectURL(entry.file) : mediaUrl(entry.url)} alt={`${label} preview`} /></> : <Box className="empty-image-slot" role="button" tabIndex={0} aria-label={`Add ${label}`} onClick={pick} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') pick(); }}>+</Box>}
      <Typography variant="caption">{label}</Typography>
    </Box>;
  };
  return <PageMessage title="Product listing"><Typography sx={{ mb: 2 }}>Amazon-style classification: Department → Category → Subcategory. Use the controls below each existing product to arrange it on the homepage.</Typography>{editingProduct && <Alert severity="info" sx={{ mb: 2 }}>Editing: <strong>{editingProduct.name}</strong></Alert>}<Box component="form" onSubmit={submit} sx={{ display: 'grid', gridTemplateColumns: { md: 'repeat(2, 1fr)' }, gap: 2 }}>{error && <Alert severity="error" sx={{ gridColumn: '1 / -1' }}>{error}</Alert>}{categoriesError && <Alert severity="error" sx={{ gridColumn: '1 / -1' }}>{categoriesError}</Alert>}{!categoriesLoading && !categoriesError && categories.length === 0 && <Alert severity="info" sx={{ gridColumn: '1 / -1' }}>No categories are available. Create a category before adding a product.</Alert>}<TextField required label="Product name" value={form.name} onChange={(e) => setField('name', e.target.value)} /><TextField required label="SKU" value={form.sku} onChange={(e) => setField('sku', e.target.value)} /><TextField required type="number" inputProps={{ min: 0 }} label="Price (₹)" value={form.price} onChange={(e) => setField('price', e.target.value)} /><TextField type="number" inputProps={{ min: 0 }} label="Sale price (₹)" value={form.salePrice} onChange={(e) => setField('salePrice', e.target.value)} /><TextField required type="number" inputProps={{ min: 0 }} label="Stock" value={form.stock} onChange={(e) => setField('stock', e.target.value)} /><TextField label="Brand" value={form.brand} onChange={(e) => setField('brand', e.target.value)} /><Box sx={{ gridColumn: { md: '1 / -1' }, display: 'grid', gap: 1 }}>{links.map((url, index) => <Box key={index} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><TextField fullWidth type="url" label={index === 0 ? 'Marketplace product link' : `Marketplace product link ${index + 1}`} placeholder="Amazon / Flipkart / Meesho link" value={url} onChange={(e) => updateLinks(links.map((link, i) => i === index ? e.target.value : link))} /><IconButton color="primary" aria-label="Add marketplace link" onClick={() => updateLinks([...links, ''])}><AddIcon /></IconButton>{links.length > 1 && <IconButton color="error" aria-label="Remove marketplace link" onClick={() => updateLinks(links.filter((_, i) => i !== index))}><CloseIcon /></IconButton>}</Box>)}</Box><CategoryHierarchyFields categories={categories} values={form} onChange={(values) => setForm((current) => ({ ...current, ...values }))} required={!editingProduct} disabled={categoriesLoading || Boolean(categoriesError)} /><Button variant="outlined" component="label">Select front image<input ref={frontImageInput} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={selectFrontImage} /></Button><Button variant="outlined" component="label">Select additional images (up to 4, 5 MB each)<input ref={additionalImagesInput} hidden type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={selectAdditionalImages} /></Button><Button variant="outlined" component="label">Select product video (MP4, WebM, OGG; max 25MB)<input ref={videoInput} hidden type="file" accept="video/mp4,video/webm,video/ogg" onChange={(e) => { setError(''); setVideo(e.target.files?.[0] || null); }} /></Button><TextField required multiline minRows={3} label="Description" sx={{ gridColumn: { md: '1 / -1' } }} value={form.description} onChange={(e) => setField('description', e.target.value)} /><Box sx={{ gridColumn: '1 / -1' }}><Typography sx={{ mb: 1 }}>Images and product video:</Typography><Box className="upload-preview-row">{Array.from({ length: 5 }, (_, index) => previewImage(index))}<Box className={`upload-preview video-preview ${video ? '' : 'empty-preview'}`}>{video ? <><IconButton className="remove-preview-image" size="small" aria-label="Remove product video" onClick={() => { setVideo(null); videoInput.current.value = ''; }}><CloseIcon fontSize="small" /></IconButton><video controls preload="metadata" src={URL.createObjectURL(video)} /></> : <Box className="empty-image-slot" role="button" tabIndex={0} aria-label="Add product video" onClick={() => videoInput.current?.click()} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') videoInput.current?.click(); }}>+</Box>}<Typography variant="caption">Product video</Typography></Box></Box></Box><Box sx={{ display: 'flex', gap: 1 }}><Button type="submit" variant="contained" disabled={saving}>{saving ? 'Saving...' : 'Publish listing'}</Button><Button type="button" variant="outlined" disabled={saving} onClick={() => saveProduct(null, true)}>Save as draft</Button>{editingProduct && <Button onClick={resetForm}>Cancel edit</Button>}</Box></Box><Typography variant="h5" sx={{ mt: 5, mb: 2 }}>Existing products and uploaded media</Typography><Box className="admin-product-grid">{products.map((product) => <Card key={product._id}><CardContent><Typography fontWeight={700}>{product.name}</Typography><Typography variant="body2">{[product.department, product.productCategory, product.subcategory].filter(Boolean).join(' → ') || 'Unclassified'}</Typography><Typography variant="body2">Current category: {product.category?.name || categories.find((item) => item._id === categoryAssignmentFor(product))?.name || product.categoryName || product.productCategory || 'Unassigned'}</Typography><Box sx={{ display: 'flex', gap: 1, mt: 1, flexWrap: 'wrap', alignItems: 'center' }}><TextField select size="small" label="Assign category" disabled={categoriesLoading || Boolean(categoriesError) || categories.length === 0} value={categoryAssignmentFor(product)} onChange={(event) => setCategoryAssignments((current) => ({ ...current, [product._id]: event.target.value }))} sx={{ minWidth: 220 }}><MenuItem value="">Unassigned</MenuItem>{categories.map((item) => <MenuItem key={item._id} value={item._id}>{item.name}</MenuItem>)}</TextField><Button size="small" variant="outlined" disabled={!categoryAssignmentFor(product) || categoriesLoading || Boolean(categoriesError)} onClick={() => saveCategoryAssignment(product)}>Save category only</Button></Box><Box sx={{ display:'flex', alignItems:'center', gap:1, my:0.75 }}><TextField size="small" type="number" inputProps={{ min: 1, step: 1 }} label="Home page position" defaultValue={product.homePageOrder || ''} helperText="1 = first" onBlur={(event) => saveHomepagePosition(product, event.target.value)} /><Box sx={{ display:'flex', alignItems:'center', gap:0.5 }}><IconButton size="small" aria-label={`Move ${product.name} earlier`} onClick={() => moveHomepageProduct(product,-1)}><ArrowUpwardIcon fontSize="small" /></IconButton><IconButton size="small" aria-label={`Move ${product.name} later`} onClick={() => moveHomepageProduct(product,1)}><ArrowDownwardIcon fontSize="small" /></IconButton><Typography variant="caption">Move</Typography></Box></Box><Typography variant="body2" sx={{ mb: 1.5 }}>{product.images?.length || 0}/5 images</Typography><Box className="admin-image-grid">{product.images?.map((image, index) => <Box key={image} className="admin-image-wrap"><img src={mediaUrl(image)} alt={`${product.name} ${index + 1}`} className="admin-uploaded-image" />{product.primaryImage === image && <span className="front-image-label">Front image</span>}</Box>)}{!product.images?.length && <Typography variant="body2" color="text.secondary">No product image uploaded</Typography>}</Box>{product.video && <video controls preload="metadata" className="admin-uploaded-video" src={mediaUrl(product.video)} />}<Box sx={{ display: 'flex', gap: 1, mt: 2 }}><Button variant="outlined" size="small" onClick={() => beginEdit(product)}>Edit product</Button><Button color="error" variant="outlined" size="small" onClick={() => deleteProduct(product)}>Delete product</Button></Box></CardContent></Card>)}</Box><Snackbar open={Boolean(toast)} autoHideDuration={3500} onClose={(_, reason) => { if (reason !== 'clickaway') setToast(''); }} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}><Alert onClose={() => setToast('')} severity="success" variant="filled" sx={{ width: '100%' }}>{toast}</Alert></Snackbar></PageMessage>;
}
