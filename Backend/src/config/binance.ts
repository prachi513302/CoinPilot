
import axios from "axios";

const binanceClient = axios.create({
  baseURL: "https://api.binance.com",
  timeout: 10000, //waiting time
  headers: {
    "Content-Type": "application/json",
  },
});

export default binanceClient;
