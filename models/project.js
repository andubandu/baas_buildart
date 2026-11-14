const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    subtitle: { type: String },
    subtitle_en: { type: String },
    location: { type: String },
    location_en: { type: String },
    status: { type: String },
    year: { type: Number },
    apartments: { type: Number },
    floors: { type: Number, default: null },
    image: { type: String },
    other_images: [{ type: String }],
    apartments_available: { type: Number },
  },
  {
    collection: 'project', // Changed from 'projects' to 'project'
    strict: false,
  }
);

module.exports = mongoose.model('Project', projectSchema);