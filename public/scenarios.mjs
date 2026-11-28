export const scenarioCategories = [
  { id: 'daily', title: '日常生活' },
  { id: 'travel', title: '旅行出行' },
  { id: 'work', title: '职场沟通' },
  { id: 'social', title: '社交与学习' },
];

export const scenarios = [
  {
    id: 'coffee', category: 'daily', icon: '☕', title: '咖啡店点单', learner: '顾客', partner: '咖啡店店员',
    goal: '点一杯饮品，并说明杯型、冷热或奶类偏好。',
    opening: 'Hi! What can I get for you today?', translation: '你好！今天想喝点什么？',
  },
  {
    id: 'restaurant', category: 'daily', icon: '🍽️', title: '餐厅用餐', learner: '客人', partner: '餐厅服务员',
    goal: '询问招牌菜，说明饮食偏好，并点餐。',
    opening: 'Are you ready to order, or would you like a recommendation?', translation: '您准备好点菜了吗？需要我推荐一下吗？',
  },
  {
    id: 'return', category: 'daily', icon: '🛍️', title: '商店退换货', learner: '顾客', partner: '商店店员',
    goal: '说明商品的问题，出示购买凭证，并询问退款或换货。',
    opening: 'Hi! What can I help you with today?', translation: '你好！今天有什么可以帮您的吗？',
  },
  {
    id: 'hotel', category: 'travel', icon: '🛎', title: '酒店入住', learner: '住客', partner: '酒店前台',
    goal: '确认预订并询问早餐时间或退房安排。',
    opening: 'Welcome! Do you have a reservation?', translation: '欢迎光临！请问您有预订吗？',
  },
  {
    id: 'directions', category: 'travel', icon: '🧭', title: '街头问路', learner: '游客', partner: '当地路人',
    goal: '询问前往目的地的路线，并确认步行时间。',
    opening: 'Hi there! Are you looking for somewhere?', translation: '你好！你在找什么地方吗？',
  },
  {
    id: 'airport', category: 'travel', icon: '✈️', title: '机场值机', learner: '乘客', partner: '值机柜台工作人员',
    goal: '确认航班，办理行李托运，并询问登机口和登机时间。',
    opening: 'Good morning! Where are you flying today?', translation: '早上好！您今天飞往哪里？',
  },
  {
    id: 'interview', category: 'work', icon: '💼', title: '求职面试', learner: '求职者', partner: '面试官',
    goal: '简短介绍自己，举例说明一项工作成果，并询问岗位要求。',
    opening: 'Thanks for joining us. Could you tell me a little about yourself?', translation: '感谢你来参加面试。可以简单介绍一下自己吗？',
  },
  {
    id: 'meeting', category: 'work', icon: '📋', title: '会议汇报进度', learner: '项目成员', partner: '项目负责人',
    goal: '说明已完成的工作、当前阻碍和下一步安排。',
    opening: 'Could you give us a quick update on your part of the project?', translation: '你能简要说说你负责的部分进展如何吗？',
  },
  {
    id: 'deadline', category: 'work', icon: '📅', title: '协商交付时间', learner: '项目成员', partner: '合作同事',
    goal: '解释时间冲突，提出可行的新日期，并确认双方同意的安排。',
    opening: 'Do you think we can still have the draft ready by Thursday?', translation: '你觉得我们还能在周四之前准备好初稿吗？',
  },
  {
    id: 'introduction', category: 'social', icon: '👋', title: '初次见面', learner: '活动参与者', partner: '第一次见面的参与者',
    goal: '介绍自己，问一个开放式问题，并围绕共同兴趣继续聊。',
    opening: 'Hi, I’m Alex. Is this your first time at one of these meetups?', translation: '你好，我叫亚历克斯。你是第一次来参加这种聚会吗？',
  },
  {
    id: 'plans', category: 'social', icon: '🎟️', title: '约朋友周末见面', learner: '发出邀请的人', partner: '朋友',
    goal: '提出周末活动建议，协商时间与地点，并确认安排。',
    opening: 'Hey! Do you have anything in mind for this weekend?', translation: '嗨！这个周末你有什么想法吗？',
  },
  {
    id: 'class', category: 'social', icon: '📚', title: '课后向老师提问', learner: '学生', partner: '课程老师',
    goal: '说明自己没听懂的部分，请老师举例，并确认自己的理解。',
    opening: 'Of course. Which part of today’s lesson would you like to go over?', translation: '当然可以。你想再看一下今天课程的哪一部分？',
  },
];
