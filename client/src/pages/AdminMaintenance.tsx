import React, { useState, useEffect } from 'react';
import { getAllMaintenance, updateMaintenanceStatus } from '../api';
import { MaintenanceReport, SHIFT_SHORT, MAINTENANCE_STATUS_LABELS, MAINTENANCE_STATUS_CLASS } from '../types';

interface Props {
  showToast: (msg: string, type?: string) => void;
}

export default function AdminMaintenance({ showToast }: Props) {
  const [allReports, setAllReports] = useState<MaintenanceReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [editingReport, setEditingReport] = useState<MaintenanceReport | null>(null);
  const [editStatus, setEditStatus] = useState<string>('');
  const [editNote, setEditNote] = useState<string>('');

  const reports = statusFilter === 'all'
    ? allReports
    : allReports.filter(r => r.status === statusFilter);

  useEffect(() => {
    loadReports();
  }, []);

  async function loadReports() {
    setLoading(true);
    try {
      const data = await getAllMaintenance();
      setAllReports(data);
    } catch (err: any) {
      showToast(err.message || '加载数据失败', 'error');
    } finally {
      setLoading(false);
    }
  }

  const handleStatusChange = (report: MaintenanceReport) => {
    setEditingReport(report);
    setEditStatus(report.status);
    setEditNote(report.handle_note || '');
  };

  const isDirty = editingReport && (
    editStatus !== editingReport.status ||
    editNote !== (editingReport.handle_note || '')
  );

  const handleCloseModal = () => {
    if (isDirty) {
      if (window.confirm('有未保存的更改，确定要关闭吗？')) {
        setEditingReport(null);
      }
    } else {
      setEditingReport(null);
    }
  };

  const handleSaveStatus = async () => {
    if (!editingReport) return;
    setUpdatingId(editingReport.id);
    try {
      await updateMaintenanceStatus(editingReport.id, editStatus, editNote);
      showToast('状态更新成功');
      setEditingReport(null);
      loadReports();
    } catch (err: any) {
      showToast(err.message || '更新失败', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const stats = {
    total: allReports.length,
    pending: allReports.filter(r => r.status === 'pending').length,
    processing: allReports.filter(r => r.status === 'processing').length,
    resolved: allReports.filter(r => r.status === 'resolved').length,
  };

  if (loading) {
    return <div className="loading"><div className="spinner" /></div>;
  }

  return (
    <div>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">报备总数</div>
          <div className="stat-value">{stats.total}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">待处理</div>
          <div className="stat-value danger">{stats.pending}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">处理中</div>
          <div className="stat-value warning">{stats.processing}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">已解决</div>
          <div className="stat-value success">{stats.resolved}</div>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: '#666', marginRight: 8 }}>状态筛选：</span>
          {(['all', 'pending', 'processing', 'resolved'] as const).map(s => (
            <button
              key={s}
              className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setStatusFilter(s)}
            >
              {{ all: '全部', pending: '待处理', processing: '处理中', resolved: '已解决' }[s]}
            </button>
          ))}
        </div>
        <button className="btn btn-outline btn-sm" onClick={loadReports}>刷新</button>
      </div>

      <div className="card">
        <div className="card-title">维修报备列表</div>
        {reports.length === 0 ? (
          <div className="empty-state">
            <p>暂无报备记录</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>日期</th>
                  <th>司机</th>
                  <th>联系电话</th>
                  <th>线路</th>
                  <th>车牌号</th>
                  <th>班次</th>
                  <th>故障时间</th>
                  <th>故障描述</th>
                  <th>故障地点</th>
                  <th>状态</th>
                  <th>处理人</th>
                  <th>处理时间</th>
                  <th>处理备注</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {reports.map(r => (
                  <tr key={r.id}>
                    <td>{r.date}</td>
                    <td>{r.driver_name}</td>
                    <td>{r.driver_phone}</td>
                    <td>{r.route_no} {r.route_name}</td>
                    <td>{r.plate_no}</td>
                    <td>{SHIFT_SHORT[r.shift] || r.shift}</td>
                    <td>{r.fault_time}</td>
                    <td style={{ maxWidth: 200, wordBreak: 'break-all' }}>{r.fault_description}</td>
                    <td>{r.fault_location || '-'}</td>
                    <td>
                      <span className={`tag ${MAINTENANCE_STATUS_CLASS[r.status]}`}>
                        {MAINTENANCE_STATUS_LABELS[r.status]}
                      </span>
                    </td>
                    <td>{r.handled_by_name || '-'}</td>
                    <td>{r.handled_at ? r.handled_at.substring(0, 16) : '-'}</td>
                    <td style={{ maxWidth: 150, wordBreak: 'break-all' }}>{r.handle_note || '-'}</td>
                    <td>
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => handleStatusChange(r)}
                        disabled={updatingId === r.id}
                      >
                        {updatingId === r.id ? '处理中...' : '标记处理'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editingReport && (
        <div className="modal-overlay" onClick={handleCloseModal}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3>处理维修报备</h3>
            <div style={{ marginBottom: 16, padding: 12, background: '#f8f9fa', borderRadius: 8 }}>
              <div style={{ fontSize: 13, color: '#666', marginBottom: 4 }}>故障信息</div>
              <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 4 }}>
                {editingReport.route_no} {editingReport.route_name} - {editingReport.plate_no}
              </div>
              <div style={{ fontSize: 13, color: '#555' }}>
                司机：{editingReport.driver_name} ({editingReport.driver_phone})
              </div>
              <div style={{ fontSize: 13, color: '#555', marginTop: 4 }}>
                故障：{editingReport.fault_description}
              </div>
              {editingReport.fault_location && (
                <div style={{ fontSize: 13, color: '#555' }}>
                  地点：{editingReport.fault_location}
                </div>
              )}
            </div>
            <div className="form-group">
              <label>处理状态</label>
              <select value={editStatus} onChange={e => setEditStatus(e.target.value)}>
                <option value="pending">待处理</option>
                <option value="processing">处理中</option>
                <option value="resolved">已解决</option>
              </select>
            </div>
            <div className="form-group">
              <label>处理备注</label>
              <textarea
                value={editNote}
                onChange={e => setEditNote(e.target.value)}
                placeholder="请填写处理情况说明，如：已安排维修人员、已更换零件等"
                rows={3}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  border: '1px solid #ddd',
                  borderRadius: '8px',
                  fontSize: '14px',
                  outline: 'none',
                  resize: 'vertical',
                  fontFamily: 'inherit',
                }}
              />
            </div>
            <div className="modal-actions">
              <button className="btn btn-outline" onClick={handleCloseModal}>取消</button>
              <button
                className="btn btn-primary"
                onClick={handleSaveStatus}
                disabled={updatingId === editingReport.id}
              >
                {updatingId === editingReport.id ? '保存中...' : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
