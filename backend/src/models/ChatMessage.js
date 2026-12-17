import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    question: { type: String, required: true, maxlength: 2000 },
    answer: { type: String, required: true },
    sources: [
      {
        _id: false,
        documentId: mongoose.Schema.Types.ObjectId,
        title: String,
        chunkIndex: Number,
        score: Number,
      },
    ],
    mode: { type: String, enum: ['gemini', 'demo'], default: 'demo' },
    answered: { type: Boolean, default: true }, // false when info wasn't found in policies
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export default mongoose.model('ChatMessage', chatSchema);
