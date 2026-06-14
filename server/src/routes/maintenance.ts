import { Router, Request, Response } from 'express';
import db from '../db';
import { authMiddleware, adminOnly } from '../middleware/auth';
import { AuthPayload, MaintenanceReportWithDetail } from '../types';

const router = Router();

const MAX_FAULT_DESCRIPTION_LENGTH = 500;
const MAX_FAULT_LOCATION_LENGTH = 200;
const MAX_HANDLE_NOTE_LENGTH = 500;

function getCurrentShiftSchedule(userId: number) {
  const today = new Date().toISOString().split('T')[0];
  return db.prepare(`
    SELECT s.id as schedule_id, s.driver_id, s.route_id, s.date, s.shift,
           r.name as route_name, r.route_no, r.plate_no
    FROM schedules s
    JOIN routes r ON s.route_id = r.id
    WHERE s.driver_id = ? AND s.date = ?
  `).get(userId, today);
}

// POST /api/maintenance - 驾驶员提交故障报备
router.post('/', authMiddleware, (req: Request, res: Response) => {
  const user = (req as any).user as AuthPayload;
  const { fault_description, fault_location } = req.body;

  if (!fault_description || !fault_description.trim()) {
    res.status(400).json({ error: '请填写故障描述' });
    return;
  }

  if (fault_description.length > MAX_FAULT_DESCRIPTION_LENGTH) {
    res.status(400).json({ error: `故障描述不能超过${MAX_FAULT_DESCRIPTION_LENGTH}字` });
    return;
  }

  if (fault_location && fault_location.length > MAX_FAULT_LOCATION_LENGTH) {
    res.status(400).json({ error: `故障地点不能超过${MAX_FAULT_LOCATION_LENGTH}字` });
    return;
  }

  const schedule = getCurrentShiftSchedule(user.userId);
  if (!schedule) {
    res.status(404).json({ error: '当前没有排班，无法提交维修报备' });
    return;
  }

  const faultTime = new Date().toTimeString().split(' ')[0].substring(0, 5);
  const result = db.prepare(`
    INSERT INTO maintenance_reports
    (schedule_id, driver_id, route_id, fault_description, fault_location, fault_time)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    schedule.schedule_id,
    user.userId,
    schedule.route_id,
    fault_description.trim(),
    (fault_location || '').trim(),
    faultTime
  );

  const report = db.prepare(`
    SELECT mr.*,
           u.name as driver_name, u.phone as driver_phone,
           r.name as route_name, r.route_no, r.plate_no,
           s.date, s.shift,
           NULL as handled_by_name
    FROM maintenance_reports mr
    JOIN users u ON mr.driver_id = u.id
    JOIN routes r ON mr.route_id = r.id
    JOIN schedules s ON mr.schedule_id = s.id
    WHERE mr.id = ?
  `).get(result.lastInsertRowid) as MaintenanceReportWithDetail;

  res.json({ message: '故障报备提交成功', report });
});

// GET /api/maintenance/mine - 驾驶员查看本人报备记录
router.get('/mine', authMiddleware, (req: Request, res: Response) => {
  const user = (req as any).user as AuthPayload;

  const reports = db.prepare(`
    SELECT mr.*,
           u.name as driver_name, u.phone as driver_phone,
           r.name as route_name, r.route_no, r.plate_no,
           s.date, s.shift,
           hu.name as handled_by_name
    FROM maintenance_reports mr
    JOIN users u ON mr.driver_id = u.id
    JOIN routes r ON mr.route_id = r.id
    JOIN schedules s ON mr.schedule_id = s.id
    LEFT JOIN users hu ON mr.handled_by = hu.id
    WHERE mr.driver_id = ?
    ORDER BY mr.created_at DESC
  `).all(user.userId) as MaintenanceReportWithDetail[];

  res.json(reports);
});

// GET /api/maintenance/current - 驾驶员获取当前班次信息（用于报备前检查）
router.get('/current', authMiddleware, (req: Request, res: Response) => {
  const user = (req as any).user as AuthPayload;
  const schedule = getCurrentShiftSchedule(user.userId);
  res.json(schedule || null);
});

// GET /api/maintenance - 管理员查看所有报备记录
router.get('/', authMiddleware, adminOnly, (req: Request, res: Response) => {
  const { status } = req.query;

  let sql = `
    SELECT mr.*,
           u.name as driver_name, u.phone as driver_phone,
           r.name as route_name, r.route_no, r.plate_no,
           s.date, s.shift,
           hu.name as handled_by_name
    FROM maintenance_reports mr
    JOIN users u ON mr.driver_id = u.id
    JOIN routes r ON mr.route_id = r.id
    JOIN schedules s ON mr.schedule_id = s.id
    LEFT JOIN users hu ON mr.handled_by = hu.id
  `;
  const params: any[] = [];

  if (status && status !== 'all') {
    sql += ' WHERE mr.status = ?';
    params.push(status);
  }

  sql += ' ORDER BY mr.created_at DESC';

  const reports = db.prepare(sql).all(...params) as MaintenanceReportWithDetail[];
  res.json(reports);
});

// PUT /api/maintenance/:id/status - 管理员更新报备状态
router.put('/:id/status', authMiddleware, adminOnly, (req: Request, res: Response) => {
  const user = (req as any).user as AuthPayload;
  const reportId = Number(req.params.id);
  const { status, handle_note } = req.body;

  if (!['pending', 'processing', 'resolved'].includes(status)) {
    res.status(400).json({ error: '无效的状态值' });
    return;
  }

  if (handle_note && handle_note.length > MAX_HANDLE_NOTE_LENGTH) {
    res.status(400).json({ error: `处理备注不能超过${MAX_HANDLE_NOTE_LENGTH}字` });
    return;
  }

  const existing = db.prepare('SELECT * FROM maintenance_reports WHERE id = ?').get(reportId);
  if (!existing) {
    res.status(404).json({ error: '报备记录不存在' });
    return;
  }

  const handledAt = new Date().toISOString().replace('T', ' ').substring(0, 19);

  db.prepare(`
    UPDATE maintenance_reports
    SET status = ?, handled_by = ?, handled_at = ?, handle_note = ?
    WHERE id = ?
  `).run(
    status,
    user.userId,
    handledAt,
    (handle_note || '').trim(),
    reportId
  );

  const updated = db.prepare(`
    SELECT mr.*,
           u.name as driver_name, u.phone as driver_phone,
           r.name as route_name, r.route_no, r.plate_no,
           s.date, s.shift,
           hu.name as handled_by_name
    FROM maintenance_reports mr
    JOIN users u ON mr.driver_id = u.id
    JOIN routes r ON mr.route_id = r.id
    JOIN schedules s ON mr.schedule_id = s.id
    LEFT JOIN users hu ON mr.handled_by = hu.id
    WHERE mr.id = ?
  `).get(reportId) as MaintenanceReportWithDetail;

  res.json({ message: '状态更新成功', report: updated });
});

export default router;
