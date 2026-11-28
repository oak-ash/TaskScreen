export function formatDateTime(ms: number | null | undefined): string {
  if (!ms || ms <= 0) {
    return '未知时间';
  }
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(ms));
}

export function formatExpiry(savedAt: number | null, hours: number): string {
  if (!savedAt) {
    return '未设置任务';
  }
  return formatDateTime(savedAt + hours * 3_600_000);
}

export function formatRemaining(savedAt: number | null, hours: number, now: number): string {
  if (!savedAt) {
    return '尚未保存任务';
  }
  const remaining = savedAt + hours * 3_600_000 - now;
  if (remaining <= 0) {
    return '已过期';
  }
  const minutes = Math.ceil(remaining / 60_000);
  if (minutes < 60) {
    return `约 ${minutes} 分钟后过期`;
  }
  const totalHours = Math.floor(minutes / 60);
  if (totalHours < 24) {
    return `约 ${totalHours} 小时后过期`;
  }
  return `约 ${Math.floor(totalHours / 24)} 天后过期`;
}
