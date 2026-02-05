import mongoose from "mongoose";
import app from "./app.js";
import { env } from "./config/env.js";

async function start() {
  try {
    await mongoose.connect(env.mongoUri, {
      autoIndex: true,
    });
    console.log("Connected to MongoDB");

    app.listen(env.port, () => {
      console.log(`Server running on port ${env.port}`);
    });
  } catch (err) {
    console.error("Failed to start server", err);
    process.exit(1);
  }
}

start();

