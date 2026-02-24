import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import { initDatabase, type DatabaseConnection } from './db/database.js';
import { HistoryRepository } from './db/history-repository.js';
import { AnalyzeService } from './services/analyze-service.js';
import { HistoryService } from './services/history-service.js';
import { createAnalyzeRouter } from './routes/analyze.js';
import { createHistoryRouter } from './routes/history.js';
import { ContactRepository } from './db/contact-repository.js';
import { ContactService } from './services/contact-service.js';
import { createContactsRouter } from './routes/contacts.js';
import { ClipboardMonitor } from './services/clipboard-monitor.js';
import { CoachEngine } from './services/coach-engine.js';
import { SimulatorService } from './services/simulator-service.js';
import { createSimulatorRouter } from './routes/simulator.js';
import { createMonitorRouter } from './routes/monitor.js';
import { createServer } from 'http';

export async function createApp(dbPath?: string): Promise<{ app: express.Application; conn: DatabaseConnection; analyzeService: AnalyzeService; contactService: ContactService }> {
  const conn = await initDatabase(dbPath);

  const historyRepository = new HistoryRepository(conn);
  const contactRepository = new ContactRepository(conn);
  const analyzeService = new AnalyzeService(historyRepository, contactRepository);
  const historyService = new HistoryService(historyRepository);

  const contactService = new ContactService(contactRepository);

  const app = express();

  // Middleware
  app.use(express.json({ limit: '1mb' }));
  app.use(cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    allowedHeaders: ['Content-Type', 'Accept'],
  }));

  // Simulator service
  let simulatorService: SimulatorService | undefined;
  try {
    simulatorService = new SimulatorService(contactService);
  } catch {
    console.warn('[模拟器] 无可用 AI 服务，模拟器功能不可用');
  }

  // Routes
  app.use('/api/analyze', createAnalyzeRouter(analyzeService));
  app.use('/api/history', createHistoryRouter(historyService));
  app.use('/api/contacts', createContactsRouter(contactService));
  if (simulatorService) {
    app.use('/api/simulator', createSimulatorRouter(simulatorService));
  }
  app.use('/api/monitor', createMonitorRouter());

  // Global error handling middleware (must be after all routes)
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({
      error: { type: 'InternalError', message: '服务器内部错误' },
    });
  });

  return { app, conn, analyzeService, contactService };
}

// Start server
const PORT = process.env.PORT || 3000;
createApp().then(({ app, analyzeService, contactService }) => {
  const server = createServer(app);

  // Create CoachEngine (optional — requires DEEPSEEK_API_KEY)
  let coachEngine: CoachEngine | undefined;
  try {
    coachEngine = new CoachEngine();
    console.log('[教练引擎] 已初始化');
  } catch {
    console.warn('[教练引擎] DEEPSEEK_API_KEY 未配置，教练功能不可用');
  }

  // Clipboard monitor with WebSocket + coach integration
  const clipboardMonitor = new ClipboardMonitor(analyzeService, contactService, coachEngine);
  clipboardMonitor.attach(server);

  server.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
    console.log(`剪贴板监听 WebSocket: ws://localhost:${PORT}/ws/clipboard`);
  });
});
