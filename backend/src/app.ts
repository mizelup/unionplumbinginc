import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import routes from './routes';
import { globalLimiter } from './middlewares/rateLimiters';
import { originCheck } from './middlewares/originCheck';
import { errorHandler, notFound } from './middlewares/errorHandler';

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

if (env.isProd) {
  app.use((req, res, next) =>
    req.secure ? next() : res.redirect(301, `https://${req.headers.host}${req.originalUrl}`),
  );
}

app.use(helmet());
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(globalLimiter);
app.use(originCheck);

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

export default app;