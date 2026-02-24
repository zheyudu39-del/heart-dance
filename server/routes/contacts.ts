import { Router, Request, Response } from 'express';
import { ContactService, DuplicateNameError } from '../services/contact-service.js';

export function createContactsRouter(contactService: ContactService): Router {
  const router = Router();

  // GET /api/contacts — 联系人列表
  router.get('/', (_req: Request, res: Response) => {
    const contacts = contactService.getAllContacts();
    res.json(contacts);
  });

  // POST /api/contacts — 创建联系人
  router.post('/', (req: Request, res: Response) => {
    const { name, note } = req.body;

    try {
      const contact = contactService.createContact(name, note);
      res.status(201).json(contact);
    } catch (err) {
      if (err instanceof DuplicateNameError) {
        res.status(409).json({
          error: { type: 'DuplicateName', message: '联系人名称已存在' },
        });
        return;
      }
      if (err instanceof Error && err.message === '联系人名称不能为空') {
        res.status(400).json({
          error: { type: 'ValidationError', message: '联系人名称不能为空' },
        });
        return;
      }
      throw err;
    }
  });

  // GET /api/contacts/:id — 联系人详情含历史记录
  router.get('/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const contact = contactService.getContactById(id);
    if (!contact) {
      res.status(404).json({
        error: { type: 'NotFound', message: '联系人不存在' },
      });
      return;
    }
    res.json(contact);
  });

  // DELETE /api/contacts/:id — 删除联系人
  router.delete('/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const deleted = contactService.deleteContact(id);
    if (!deleted) {
      res.status(404).json({
        error: { type: 'NotFound', message: '联系人不存在' },
      });
      return;
    }
    res.status(204).send();
  });

  return router;
}
