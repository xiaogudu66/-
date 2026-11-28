const api = require('../../utils/api');

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function quTypeText(quType) {
  if (quType === 2) return '多选题';
  if (quType === 3) return '判断题';
  return '单选题';
}

Page({
  data: {
    categoryId: null,
    questions: [],
    currentIndex: 0,
    totalCount: 0,
    currentQuestion: null,
    selectedOption: null,
    showResult: false,
    isCorrect: false,
    rightAnswer: '',
    analysis: '',
    hasNext: false,
    finished: false,
    correctCount: 0,
    loading: true
  },

  onLoad(options) {
    if (!api.requireLogin()) return;
    const categoryId = options.categoryId ? Number(options.categoryId) : null;
    this.setData({ categoryId });
    this.loadQuestions(categoryId);
  },

  loadQuestions(categoryId) {
    this.setData({ loading: true });
    api.request(`/api/v1/student/questions/practice?categoryId=${categoryId || ''}&count=20`)
      .then(list => {
        if (!list || list.length === 0) {
          wx.showModal({
            title: '提示',
            content: '该分类暂无题目',
            showCancel: false,
            success: () => wx.navigateBack()
          });
          return;
        }
        const questions = list.map((q, i) => ({
          ...q,
          typeText: quTypeText(q.quType),
          options: (q.options || []).map((o, j) => ({
            ...o,
            label: LETTERS.charAt(j)
          }))
        }));
        this.setData({
          questions,
          totalCount: questions.length,
          currentIndex: 0,
          currentQuestion: questions[0],
          hasNext: questions.length > 1,
          loading: false
        });
      })
      .catch(err => {
        api.toast(err.message);
        this.setData({ loading: false });
      });
  },

  selectOption(e) {
    if (this.data.showResult) return;
    const id = e.currentTarget.dataset.id;
    this.setData({ selectedOption: id });
  },

  submitAnswer() {
    if (!this.data.selectedOption || this.data.showResult) return;
    const q = this.data.currentQuestion;
    if (!q) return;

    // 构建答案文本（选项ID）
    const answerText = String(this.data.selectedOption);

    api.request('/api/v1/student/questions/practice/check', {
      method: 'POST',
      data: { questionId: q.questionId, answerText }
    }).then(result => {
      this.setData({
        showResult: true,
        isCorrect: result.isCorrect,
        rightAnswer: result.rightAnswer,
        analysis: result.analysis || '',
        correctCount: result.isCorrect ? this.data.correctCount + 1 : this.data.correctCount
      });
    }).catch(err => {
      api.toast(err.message);
    });
  },

  nextQuestion() {
    const nextIndex = this.data.currentIndex + 1;
    if (nextIndex >= this.data.totalCount) {
      // 练习完成
      this.setData({ finished: true });
      return;
    }
    this.setData({
      currentIndex: nextIndex,
      currentQuestion: this.data.questions[nextIndex],
      selectedOption: null,
      showResult: false,
      hasNext: nextIndex < this.data.totalCount - 1
    });
  },

  goBack() {
    wx.navigateBack();
  }
});
