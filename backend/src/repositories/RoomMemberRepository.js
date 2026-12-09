const { fn, col } = require('sequelize');
const { RoomMember, User } = require('../models');

class RoomMemberRepository {
  async addMember(roomId, userId, role = 'user') {
    return await RoomMember.findOrCreate({
      where: { room_id: roomId, user_id: userId },
      defaults: { role }
    });
  }

  async findByRoomAndUser(roomId, userId) {
    return await RoomMember.findOne({ where: { room_id: roomId, user_id: userId } });
  }

  async updateRole(roomId, userId, role) {
    const member = await this.findByRoomAndUser(roomId, userId);
    if (!member) return null;
    return await member.update({ role });
  }

  async removeMember(roomId, userId) {
    return await RoomMember.destroy({
      where: { room_id: roomId, user_id: userId }
    });
  }

  async countMembers(roomId) {
    return await RoomMember.count({ where: { room_id: roomId } });
  }

  async countMembersByRooms(roomIds) {
    if (!Array.isArray(roomIds) || roomIds.length === 0) {
      return {};
    }

    const rows = await RoomMember.findAll({
      attributes: [
        'room_id',
        [fn('COUNT', col('room_id')), 'memberCount']
      ],
      where: { room_id: roomIds },
      group: ['room_id'],
      raw: true
    });

    const counts = {};
    for (const row of rows) {
      counts[row.room_id] = Number(row.memberCount) || 0;
    }
    return counts;
  }

  async getMembersByRoom(roomId) {
    return await RoomMember.findAll({
      where: { room_id: roomId },
      include: [{ model: User, attributes: ['id', 'displayName', 'email'] }]
    });
  }

  async countTotalMemberships() {
    return await RoomMember.count();
  }

  async countUniqueUsers() {
    const unique = await RoomMember.findAll({
      attributes: ['user_id'],
      group: ['user_id']
    });
    return unique.length;
  }
}

module.exports = new RoomMemberRepository();
