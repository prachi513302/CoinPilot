
const mongoose = require("mongoose");
require("dotenv").config();

async function testConnection() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Atlas Connected Successfully!");

    await mongoose.disconnect();
    console.log("MongoDB Disconnected Successfully!");
  } catch (error) {
    console.log("MongoDB Connection Failed:");
    console.log(error.message);
  }
}

testConnection();
