import { Router, Request, Response } from 'express';
import { spawn, type ChildProcess } from 'child_process';
import path from 'path';

interface MonitorProcess {
  process: ChildProcess;
  target: string;
  type: 'wechat' | 'qq';
  mode: 'wxauto' | 'screenshot' | 'clipboard';
  startedAt: string;
}

const monitors: Map<string, MonitorProcess> = new Map();

export function createMonitorRouter(): Router {
  const router = Router();

  /** 启动监听脚本 */
  router.post('/start', (req: Request, res: Response) => {
    const { target, myName, type, mode } = req.body;

    if (!target || typeof target !== 'string' || !target.trim()) {
      res.status(400).json({ error: { type: 'ValidationError', message: '请输入联系人昵称' } });
      return;
    }

    const monitorType = type === 'qq' ? 'qq' : 'wechat';
    const monitorMode = mode === 'screenshot' ? 'screenshot' : mode === 'clipboard' ? 'clipboard' : 'wxauto';
    const key = `${monitorType}:${target.trim()}`;

    // 如果已经在监听，返回已有状态
    if (monitors.has(key)) {
      const existing = monitors.get(key)!;
      res.json({ status: 'running', target: target.trim(), type: monitorType, mode: existing.mode, message: '已在监听中' });
      return;
    }

    // 选择脚本
    let scriptName: string;
    if (monitorMode === 'screenshot') {
      scriptName = 'wechat-auto-monitor.py';
    } else {
      scriptName = monitorType === 'qq' ? 'qq-monitor.py' : 'wechat-monitor.py';
    }
    const scriptPath = path.resolve(scriptName);

    // 用 spawn 启动 Python 脚本，通过 stdin 传入参数
    // 设置 PYTHONIOENCODING=utf-8 避免 Windows gbk 编码崩溃
    const child = spawn('python', ['-u', scriptPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
      cwd: path.resolve('.'),
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' },
    });

    // 发送联系人昵称和用户昵称到 stdin，然后关闭写端
    const trimmedTarget = target.trim();
    const trimmedMyName = (myName || '我').trim();
    child.stdin?.write(trimmedTarget + '\n');
    if (monitorMode !== 'screenshot') {
      child.stdin?.write(trimmedMyName + '\n');
    }
    child.stdin?.end();

    child.stdout?.on('data', (data: Buffer) => {
      console.log(`[${monitorType}-monitor] ${data.toString().trim()}`);
    });

    child.stderr?.on('data', (data: Buffer) => {
      console.error(`[${monitorType}-monitor] ${data.toString().trim()}`);
    });

    child.on('close', (code) => {
      console.log(`[${monitorType}-monitor] 进程退出，code=${code}`);
      monitors.delete(key);
    });

    child.on('error', (err) => {
      console.error(`[${monitorType}-monitor] 启动失败:`, err.message);
      monitors.delete(key);
    });

    monitors.set(key, {
      process: child,
      target: trimmedTarget,
      type: monitorType,
      mode: monitorMode,
      startedAt: new Date().toISOString(),
    });

    res.json({ status: 'started', target: trimmedTarget, type: monitorType, mode: monitorMode });
  });

  /** 停止监听脚本 */
  router.post('/stop', (req: Request, res: Response) => {
    const { target, type } = req.body;
    const monitorType = type === 'qq' ? 'qq' : 'wechat';
    const key = `${monitorType}:${(target || '').trim()}`;

    const monitor = monitors.get(key);
    if (!monitor) {
      // 尝试停止所有同类型的
      let stopped = false;
      for (const [k, m] of monitors) {
        if (m.type === monitorType) {
          m.process.kill();
          monitors.delete(k);
          stopped = true;
        }
      }
      if (stopped) {
        res.json({ status: 'stopped' });
      } else {
        res.json({ status: 'not_running', message: '没有正在运行的监听' });
      }
      return;
    }

    monitor.process.kill();
    monitors.delete(key);
    res.json({ status: 'stopped', target: monitor.target });
  });

  /** 获取监听状态 */
  router.get('/status', (_req: Request, res: Response) => {
    const running = Array.from(monitors.values()).map((m) => ({
      target: m.target,
      type: m.type,
      mode: m.mode,
      startedAt: m.startedAt,
    }));
    res.json({ monitors: running });
  });

  return router;
}
