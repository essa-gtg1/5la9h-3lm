/**
 * server.js - Main Express server for Grade 12 Educational Platform
 * Handles authentication, file uploads, and content management
 */

const express = require('express');
const multer  = require('multer');
const jwt     = require('jsonwebtoken');
const bcrypt  = require('bcryptjs');
const fs      = require('fs');
const path    = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'edu_oman_secret_2024_grade12'; // In production, use env variable

// ─── Ensure uploads folder exists ──────────────────────────────────────────
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  console.log('✅ Created uploads directory');
}

// ─── File paths ─────────────────────────────────────────────────────────────
const DATA_FILE  = path.join(__dirname, 'data.json');
const ADMIN_FILE = path.join(__dirname, 'admin.json');

// ─── Helper: Read/Write JSON ─────────────────────────────────────────────────
const readData  = () => JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
const writeData = (data) => fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
const readAdmin = () => JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8'));

// ─── Multer Configuration ────────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename:    (req, file, cb) => {
    // Unique filename: timestamp + sanitized original name
    const uniqueName = `${Date.now()}-${file.originalname.replace(/\s+/g, '_')}`;
    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  // Allow only PDF and image files
  const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('نوع الملف غير مسموح. يُسمح فقط بـ PDF والصور'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 20 * 1024 * 1024 } // 20 MB max
});

// ─── Middleware ──────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR)); // Serve uploaded files

// ─── Auth Middleware ─────────────────────────────────────────────────────────
const requireAuth = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer <token>
  if (!token) return res.status(401).json({ error: 'غير مصرح. يجب تسجيل الدخول أولاً' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'الجلسة منتهية. يرجى تسجيل الدخول مجدداً' });
    req.user = user;
    next();
  });
};

// ─── ROUTES ──────────────────────────────────────────────────────────────────

/**
 * POST /api/login
 * Authenticate admin and return JWT token
 */
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور' });

    const admin = readAdmin();
    if (username !== admin.username)
      return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });

    const passwordMatch = await bcrypt.compare(password, admin.password);
    if (!passwordMatch)
      return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });

    const token = jwt.sign(
      { username: admin.username, role: admin.role },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.json({ success: true, token, username: admin.username });
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' });
  }
});

/**
 * GET /api/content
 * Get all content (public) with optional filters
 */
app.get('/api/content', (req, res) => {
  try {
    let data = readData();
    const { type, category, search } = req.query;

    if (type)     data = data.filter(item => item.type === type);
    if (category) data = data.filter(item => item.category === category);
    if (search)   data = data.filter(item =>
      item.title.includes(search) || item.description.includes(search)
    );

    // Sort by newest first
    data.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'خطأ في قراءة البيانات' });
  }
});

/**
 * POST /api/upload  (Admin Only)
 * Upload a new content item with optional file
 */
app.post('/api/upload', requireAuth, upload.single('file'), (req, res) => {
  try {
    const { title, description, type, category } = req.body;

    if (!title || !description || !type || !category)
      return res.status(400).json({ error: 'جميع الحقول مطلوبة' });

    const data = readData();

    // Prevent exact duplicate titles
    const duplicate = data.find(item =>
      item.title.trim().toLowerCase() === title.trim().toLowerCase()
    );
    if (duplicate)
      return res.status(409).json({ error: 'يوجد محتوى بنفس العنوان مسبقاً' });

    const newItem = {
      id:          data.length > 0 ? Math.max(...data.map(i => i.id)) + 1 : 1,
      title:       title.trim(),
      description: description.trim(),
      type,
      category,
      file:        req.file ? `uploads/${req.file.filename}` : null,
      rating:      0,
      ratingCount: 0,
      downloads:   0,
      uploadedAt:  new Date().toISOString()
    };

    data.push(newItem);
    writeData(data);

    res.status(201).json({ success: true, item: newItem });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'خطأ في رفع المحتوى: ' + err.message });
  }
});

/**
 * DELETE /api/delete/:id  (Admin Only)
 * Delete a content item and its associated file
 */
app.delete('/api/delete/:id', requireAuth, (req, res) => {
  try {
    const id   = parseInt(req.params.id);
    const data = readData();
    const idx  = data.findIndex(item => item.id === id);

    if (idx === -1)
      return res.status(404).json({ error: 'المحتوى غير موجود' });

    const item = data[idx];

    // Delete physical file if exists
    if (item.file) {
      const filePath = path.join(__dirname, item.file);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    data.splice(idx, 1);
    writeData(data);

    res.json({ success: true, message: 'تم حذف المحتوى بنجاح' });
  } catch (err) {
    res.status(500).json({ error: 'خطأ في حذف المحتوى' });
  }
});

/**
 * POST /api/rate/:id
 * Rate a content item (1-5 stars)
 */
app.post('/api/rate/:id', (req, res) => {
  try {
    const id     = parseInt(req.params.id);
    const { rating } = req.body;

    if (!rating || rating < 1 || rating > 5)
      return res.status(400).json({ error: 'التقييم يجب أن يكون بين 1 و 5' });

    const data = readData();
    const item = data.find(i => i.id === id);
    if (!item) return res.status(404).json({ error: 'المحتوى غير موجود' });

    // Calculate new average rating
    const totalRating = item.rating * item.ratingCount + parseInt(rating);
    item.ratingCount  += 1;
    item.rating        = Math.round(totalRating / item.ratingCount);

    writeData(data);
    res.json({ success: true, rating: item.rating, ratingCount: item.ratingCount });
  } catch (err) {
    res.status(500).json({ error: 'خطأ في التقييم' });
  }
});

/**
 * POST /api/download/:id
 * Increment download counter
 */
app.post('/api/download/:id', (req, res) => {
  try {
    const id   = parseInt(req.params.id);
    const data = readData();
    const item = data.find(i => i.id === id);

    if (!item) return res.status(404).json({ error: 'المحتوى غير موجود' });

    item.downloads += 1;
    writeData(data);

    res.json({ success: true, downloads: item.downloads, file: item.file });
  } catch (err) {
    res.status(500).json({ error: 'خطأ في تسجيل التحميل' });
  }
});

/**
 * GET /api/verify
 * Verify token validity (used by frontend on page load)
 */
app.get('/api/verify', requireAuth, (req, res) => {
  res.json({ valid: true, username: req.user.username });
});

// ─── Multer Error Handler ────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE')
      return res.status(400).json({ error: 'حجم الملف يتجاوز الحد الأقصى (20 ميجابايت)' });
    return res.status(400).json({ error: 'خطأ في رفع الملف: ' + err.message });
  }
  if (err) return res.status(400).json({ error: err.message });
  next();
});

// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 Server running at http://localhost:${PORT}`);
  console.log(`📁 Uploads directory: ${UPLOADS_DIR}`);
});
