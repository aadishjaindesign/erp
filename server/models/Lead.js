const mongoose = require('mongoose');

const leadSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
    },
    alternatePhone: {
      type: String,
    },
    email: {
      type: String,
    },       
    message: {
      type: String,
    },
    course: {
      type: String,
      required: true,
    },
    source: {
      type: String,
      default: "popup",
    },
    // Extra detail for the source, e.g. the friend's name or which advertisement
    sourceDetail: {
      type: String,
      trim: true,
    },
    // Area / city entered on the offline lead form
    area: {
      type: String,
      trim: true,
    },
    // Next planned follow-up for the lead
    followUpDate: {
      type: Date,
    },
    status: {
      type: String,
      default: "New",
    },
    counsellor: {
      type: String,
      default: "Unassigned",
    },
    date: {
      type: Date,
      default: Date.now,
    },
    leadType: {
      type: String,
      default: "Cold", // Cold, Warm, Hot, Sale
    },
    enrolledOn: {
      type: Date,
    },
    followUpLogs: [
      {
        date: { type: String },
        text: { type: String, trim: true },
        by: { type: String, trim: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

// Indexes for fast querying, filtering, and sorting
leadSchema.index({ createdAt: -1 });
leadSchema.index({ updatedAt: -1 });
leadSchema.index({ status: 1 });
leadSchema.index({ phone: 1 });

module.exports = mongoose.model('Lead', leadSchema);
