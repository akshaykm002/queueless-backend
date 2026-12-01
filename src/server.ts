
import { env } from "./config/env.js";
import { connectDB } from "./infrastructure/database/connection.js";
import app from "./app.js";

await connectDB();

app.listen(env.PORT, () => {
  console.log(
    `QueueLess server running on port ${env.PORT}`
  );
  console.log(`Environment: ${env.NODE_ENV}`);
});
