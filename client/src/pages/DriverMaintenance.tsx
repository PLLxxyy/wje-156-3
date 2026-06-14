import React, { useState, useEffect } from 'react';
import { getCurrentShift, submitMaintenance, getMyMaintenance } from '../api';
import { MaintenanceReport, ScheduleShift, SHIFT_LABELS, MAINTENANCE_STATUS_LABELS, MAINTENANCE_STATUS_CLASS } from '../types';

interface Props {
  showToast: (msg: string, type?: string) => void;
}

export default function DriverMaintenance({ showToast }: Props) {
  const [currentShift, setCurrentShift] = useState<ScheduleShift | null>(null);
  const [myReports, setMyReports] = useState<MaintenanceReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [faultDescription, setFaultDescription] = useState('');
  const [faultLocation, setFaultLocation] = useState('');
  const [activeTab, setActiveTab] = useState<'submit' | 'history'>('submit');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('all');

  const filteredReports = historyStatusFilter === 'all'
    ? myReports
    : myReports.filter(r => r.status === historyStatusFilter);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [shift, reports] = await Promise.all([
        getCurrentShift(),
        getMyMaintenance(),
      ]);
      setCurrentShift(shift);
      setMyReports(reports);
    } catch (err: any) {
      showToast(err.message || '加载数据失败', 'error');
    } finally {
      setLoading(false);
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!faultDescription.trim()) {
      showToast('请填写故障描述', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await submitMaintenance({
        fault_description: faultDescription,
        fault_location: faultLocation,
      });
      showToast('故障报备提交成功');
      setFaultDescription('');
      setFaultLocation('');
      loadData();
      setActiveTab('history');
    } catch (err: any) {
      showToast(err.message || '提交失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const now = new Date();
  const todayStr = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;

  if (loading) {
    return <div className="loading"><div className="spinner" /></div>;
  }

  return (
    <div>
      <div className="card" style={{ display: 'flex', gap: 4, marginBottom: 20 }}>
        <button
          className={`btn btn-sm ${activeTab === 'submit' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveTab('submit')}
        >
          提交故障报备
        </button>
        <button
          className={`btn btn-sm ${activeTab === 'history' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveTab('history')}
        >
          我的报备记录
        </button>
      </div>

      {activeTab === 'submit' && (
        <>
          {!currentShift ? (
            <div className="card">
              <div className="card-title">今日班次 - {todayStr}</div>
              <div className="empty-state">
                <p>今天没有排班，无法提交维修报备</p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="attendance-card">
                <h3>当前班次信息</h3>
                <div className="attendance-info">
                  <div className="attendance-info-item">
                    <label>日期</label>
                    <span>{currentShift.date}</span>
                  </div>
                  <div className="attendance-info-item">
                    <label>班次</label>
                    <span>{SHIFT_LABELS[currentShift.shift] || currentShift.shift}</span>
                  </div>
                  <div className="attendance-info-item">
                    <label>线路</label>
                    <span>{currentShift.route_no} {currentShift.route_name}</span>
                  </div>
                  <div className="attendance-info-item">
                    <label>车牌号</label>
                    <span>{currentShift.plate_no}</span>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-title">故障信息</div>
                <div className="form-group">
                  <label>故障描述 *</label>
                  <textarea
                    value={faultDescription}
                    onChange={e => setFaultDescription(e.target.value)}
                    placeholder="请详细描述车辆故障情况，如：发动机异响、刹车失灵、轮胎爆胎等"
                    rows={4}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      border: '1px solid #ddd',
                      borderRadius: '8px',
                      fontSize: '14px',
                      outline: 'none',
                      resize: 'vertical',
                      minHeight: '100px',
                      fontFamily: 'inherit',
                    }}
                    onFocus={e => e.target.style.borderColor = '#1a73e8'}
                    onBlur={e => e.target.style.borderColor = '#ddd'}
                  />
                </div>
                <div className="form-group">
                  <label>故障地点</label>
                  <input
                    type="text"
                    value={faultLocation}
                    onChange={e => setFaultLocation(e.target.value)}
                    placeholder="请填写故障发生的具体地点，如：科技路与建设路交叉口"
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                  <button
                    type="submit"
                    className="btn btn-danger"
                    disabled={submitting || !faultDescription.trim()}
                  >
                    {submitting ? '提交中...' : '提交故障报备'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </>
      )}

      {activeTab === 'history' && (
        <div className="card">
          <div className="card-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              我的报备记录
              <span className="tag tag-normal" style={{ marginLeft: 8 }}>
                共 {myReports.length} 条
              </span>
            </div>
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <span style={{ fontSize: 13, color: '#666', marginRight: 8 }}>状态筛选：</span>
              {(['all', 'pending', 'processing', 'resolved'] as const).map(s => (
                <button
                  key={s}
                  className={`btn btn-sm ${historyStatusFilter === s ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setHistoryStatusFilter(s)}
                >
                  {{ all: '全部', pending: '待处理', processing: '处理中', resolved: '已解决' }[s]}
                </button>
              ))}
            </div>
          </div>
          {filteredReports.length === 0 ? (
            <div className="empty-state">
              <p>暂无报备记录</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>日期</th>
                    <th>班次</th>
                    <th>线路</th>
                    <th>车牌号</th>
                    <th>故障时间</th>
                    <th>故障描述</th>
                    <th>故障地点</th>
                    <th>状态</th>
                    <th>处理人</th>
                    <th>处理时间</th>
                    <th>处理备注</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReports.map(r => (
                    <tr key={r.id}>
                      <td>{r.date}</td>
                      <td>{SHIFT_LABELS[r.shift] || r.shift}</td>
                      <td>{r.route_no}</td>
                      <td>{r.plate_no}</td>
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
