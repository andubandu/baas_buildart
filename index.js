require('dotenv').config();
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');
const methodOverride = require('method-override');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const Project = require('./models/project');

const app = express();

app.set('trust proxy', 1);

app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

cloudinary.config({ secure: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
});

const projectUpload = upload.fields([
  { name: 'image_file', maxCount: 1 },
  { name: 'other_images_files', maxCount: 15 },
]);

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride('_method'));

let connectionPromise = null;
async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(process.env.MONGODB_URI)
      .then((m) => {
        console.log('Connected to MongoDB');
        return m.connection;
      })
      .catch((err) => {
        connectionPromise = null;
        throw err;
      });
  }
  return connectionPromise;
}

app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('MongoDB connection error:', err);
    res.status(500).send('Database connection failed');
  }
});

app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: process.env.MONGODB_URI,
      collectionName: 'sessions',
    }),
    cookie: {
      maxAge: 1000 * 60 * 60 * 4, // 4 hours
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    },
  })
);

function requireAuth(req, res, next) {
  if (req.session && req.session.authenticated) {
    return next();
  }
  res.redirect('/admin/login');
}

function uploadToCloudinary(fileBuffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'projects' },
      (error, result) => {
        if (error) return reject(error);
        resolve(result.secure_url);
      }
    );
    stream.end(fileBuffer);
  });
}

async function buildProjectData(req) {
  const { body, files } = req;

  let mainImage = body.image ? body.image.trim() : '';
  if (files && files.image_file && files.image_file[0]) {
    mainImage = await uploadToCloudinary(files.image_file[0].buffer);
  }

  const existingOtherImages = body.other_images
    ? body.other_images
        .split('\n')
        .map((url) => url.trim())
        .filter(Boolean)
    : [];

  let uploadedOtherImages = [];
  if (files && files.other_images_files && files.other_images_files.length > 0) {
    uploadedOtherImages = await Promise.all(
      files.other_images_files.map((file) => uploadToCloudinary(file.buffer))
    );
  }

  return {
    name: body.name,
    subtitle: body.subtitle,
    subtitle_en: body.subtitle_en,
    location: body.location,
    location_en: body.location_en,
    status: body.status,
    year: body.year ? Number(body.year) : null,
    apartments: body.apartments ? Number(body.apartments) : 0,
    floors: body.floors === '' || body.floors === undefined ? null : Number(body.floors),
    image: mainImage,
    other_images: [...existingOtherImages, ...uploadedOtherImages],
    apartments_available: body.apartments_available ? Number(body.apartments_available) : 0,
  };
}


app.get('/', (req, res) => {
  res.redirect('/admin');
});

app.get('/projects', async (req, res) => {
  try {
    const projects = await Project.find().lean();
    res.json(projects);
  } catch (err) {
    console.error('Error fetching projects:', err);
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
});

app.get('/projects/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid project ID format' });
    }
    const project = await Project.findById(id).lean();
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }
    res.json(project);
  } catch (err) {
    console.error('Error fetching project by ID:', err);
    res.status(500).json({ error: 'Failed to fetch project' });
  }
});


app.get('/admin/login', (req, res) => {
  if (req.session && req.session.authenticated) return res.redirect('/admin');
  res.render('login', { error: null });
});

app.post('/admin/login', (req, res, next) => {
  if (process.env.ADMIN_PASSWORD && req.body.password === process.env.ADMIN_PASSWORD) {
    req.session.authenticated = true;
    return req.session.save((err) => {
      if (err) return next(err);
      res.redirect('/admin');
    });
  }
  res.status(401).render('login', { error: 'Incorrect password' });
});

app.post('/admin/logout', (req, res) => {
  if (!req.session) {
    res.clearCookie('connect.sid');
    return res.redirect('/admin/login');
  }
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.redirect('/admin/login');
  });
});


app.get('/admin', requireAuth, async (req, res) => {
  try {
    const projects = await Project.find().sort({ year: -1 }).lean();
    res.render('dashboard', { projects });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).send('Failed to load dashboard');
  }
});

app.get('/project/new', requireAuth, (req, res) => {
  res.render('form', { project: null });
});

app.post('/project/new', requireAuth, projectUpload, async (req, res) => {
  try {
    const data = await buildProjectData(req);
    await Project.create(data);
    res.redirect('/admin');
  } catch (err) {
    console.error('Error creating project:', err);
    res.status(500).send('Error creating project: ' + err.message);
  }
});

app.get('/project/:id/edit', requireAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).send('Invalid project ID format');
    }
    const project = await Project.findById(req.params.id).lean();
    if (!project) return res.status(404).send('Project not found');
    res.render('form', { project });
  } catch (err) {
    console.error('Edit form error:', err);
    res.status(500).send('Failed to load edit form');
  }
});

app.put('/project/:id', requireAuth, projectUpload, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).send('Invalid project ID format');
    }
    const data = await buildProjectData(req);
    const updated = await Project.findByIdAndUpdate(req.params.id, data, { new: true });
    if (!updated) return res.status(404).send('Project not found');
    res.redirect('/admin');
  } catch (err) {
    console.error('Error updating project:', err);
    res.status(500).send('Error updating project: ' + err.message);
  }
});

app.delete('/project/:id', requireAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).send('Invalid project ID format');
    }
    const deleted = await Project.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).send('Project not found');
    res.redirect('/admin');
  } catch (err) {
    console.error('Error deleting project:', err);
    res.status(500).send('Error deleting project');
  }
});

if (!process.env.VERCEL && process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;