import { open } from "sqlite";
import sqlite3 from "sqlite3";
import fs from "fs";
import path from "path";

const dbFile = path.join(process.cwd(), "db.sqlite");

(async () => {
  const db = await open({ filename: dbFile, driver: sqlite3.Database });

  // select all fault data
  const faults = await db.all("SELECT * FROM faults");

  for (const f of faults) {
    // delete if there is a photo
    if (f.photoUrl) {
      const filePath = path.join(process.cwd(), f.photoUrl.replace("/", ""));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        console.log(`Deleted file: ${filePath}`);
      }
    }
  }

  // Delete all faults and updates from database
  await db.run("DELETE FROM updates");
  await db.run("DELETE FROM faults");

  console.log("All faults and updates deleted.");
  await db.close();
})();
