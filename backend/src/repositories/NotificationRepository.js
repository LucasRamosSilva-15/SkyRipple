const { Op } = require('sequelize');
const { Notification, User } = require('../models');

class NotificationRepository {
  async findByUserId(userId, limit = 50, offset = 0) {
    if (!userId) return [];

    return await Notification.findAll({
      where: { user_id: userId },
      order: [['created_at', 'DESC']],
      limit,
      offset
    });
  }

  async findById(id) {
    return await Notification.findByPk(id);
  }

  async create(data) {
    return await Notification.create(data);
  }

  async markAsRead(id, userId) {
    if (!id || !userId) return null;

    const notif = await Notification.findOne({
      where: { id, user_id: userId }
    });
    if (!notif) return null;
    return await notif.update({ read: true });
  }

  async markAllAsRead(userId) {
    if (!userId) return [0];

    return await Notification.update(
      { read: true },
      { where: { user_id: userId, read: false } }
    );
  }

  async delete(id, userId) {
    if (!id || !userId) return 0;

    return await Notification.destroy({
      where: { id, user_id: userId }
    });
  }

  async clearAll(userId) {
    if (!userId) return 0;

    return await Notification.destroy({
      where: { user_id: userId }
    });
  }
}

module.exports = new NotificationRepository();
