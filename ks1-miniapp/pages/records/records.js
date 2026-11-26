const api = require('../../utils/api');

Page({
  data: {
    records: [],
    loading: true
  },

  onShow() {
    if (!api.requireLogin()) return;
    this.load();
  },

  onPullDownRefresh() {
    this.load();
    wx.stopPullDownRefresh();
  },

  load() {
    this.setData({ loading: true });
    api.request('/api/v1/student/records').then(list => {
      const records = (list || []).map(item => Object.assign({}, item, {
        submittedText: api.fmtTime(item.submittedAt),
        statusText: item.status === 1 ? '已交卷' : '进行中',
        passText: item.status === 1
          ? (item.score >= (item.passScore || 60) ? '及格' : '不及格')
          : '',
        costText: Math.round((item.costSeconds || 0) / 60) + ' 分钟'
      }));
      this.setData({ records: records });
    }).catch(err => {
      api.toast(err.message);
    }).then(() => {
      this.setData({ loading: false });
    });
  },

  openRecord(e) {
    const recordId = e.currentTarget.dataset.id;
    const status = Number(e.currentTarget.dataset.status);
    if (status !== 1) {
      api.toast('本次作答尚未交卷');
      return;
    }
    wx.navigateTo({ url: '/pages/result/result?recordId=' + recordId });
  }
});
