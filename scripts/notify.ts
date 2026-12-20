import { deliver, schedule } from "../src/lib/scheduler";
schedule()
  .then(deliver)
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
