import app from './src/app.js';
import { connectDB } from './src/config/db.js';
import { env } from './src/config/env.js';

async function startServer() {
  try {
    if (env.mongoUri) {
      await connectDB();
      console.log('Connected to MongoDB');
    } else {
      console.warn('MONGO_URI is not set; starting server without database connection');
    }
  } catch (error) {
    console.error('Failed to connect to MongoDB:', error.message);
  }

  app.listen(env.port, () => {
    console.log(`PixelMart server listening on port ${env.port} (${env.nodeEnv})`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
