import cookieParser from "cookie-parser";
import cors from "cors";
import express, { NextFunction, Request, Response } from "express";
import status from "http-status";
import gloBalErroHandler from "./app/middlewares/globalErrorHandler";
import router from "./app/routes";

const app = express();

app.use(cors());
// অথবা specific origin allow
app.use(
  cors({
    origin: [
      "https://logistics-solution-seven.vercel.app",
      "https:blocks.gilbricelogisticgrp.com",
      "http://localhost:3000",
      "http://192.168.0.103:3000",
      "https://bdapis.vercel.app",
    ],
    methods: ["GET", "POST", "PATCH", "DELETE"],
    credentials: true,
  }),
);

// app.post(
//   "/api/v1/payment/webhook",
//   express.raw({ type: "application/json" }),
//   PaymentControllers.stripeWebhook,
// );

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(cookieParser());

// app.use(globalLimiter);

app.get("/", (req: Request, res: Response) => {
  res.send({
    Message: "Logistics Solutions..",
  });
});

app.use("/api/v1", router);
app.use(gloBalErroHandler);
app.use((req: Request, res: Response, next: NextFunction) => {
  res.status(status.NOT_FOUND).json({
    success: false,
    message: "Api Not Found",
    error: {
      path: req.originalUrl,
      message: "Your requested path is not found",
    },
  });
});

export default app;
