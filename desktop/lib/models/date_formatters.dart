String firstNonEmpty(List<dynamic> candidates, String fallback) {
  for (final value in candidates) {
    if (value == null) continue;
    final text = value.toString().trim();
    if (text.isNotEmpty && text != 'null') {
      return text;
    }
  }
  return fallback;
}

String? firstNonEmptyOrNull(List<dynamic> candidates) {
  for (final value in candidates) {
    if (value == null) continue;
    final text = value.toString().trim();
    if (text.isNotEmpty && text != 'null') {
      return text;
    }
  }
  return null;
}

String? emailLocalPart(dynamic email) {
  if (email == null) return null;
  final text = email.toString().trim();
  if (text.isEmpty || text == 'null') return null;
  final at = text.indexOf('@');
  return at > 0 ? text.substring(0, at) : text;
}

String? extractAvatarUrl(
  Map<String, dynamic> json, [
  List<Map<String, dynamic>?> nested = const [],
]) {
  final candidates = <dynamic>[
    json['profilePhoto'],
    json['profile_photo'],
    json['avatarUrl'],
    json['avatar_url'],
    json['avatar'],
    json['image_url'],
    json['imageUrl'],
    json['picture'],
  ];
  for (final obj in nested) {
    if (obj == null) continue;
    candidates.addAll([
      obj['profilePhoto'],
      obj['profile_photo'],
      obj['avatarUrl'],
      obj['avatar_url'],
      obj['avatar'],
      obj['image_url'],
      obj['imageUrl'],
      obj['picture'],
    ]);
  }
  return firstNonEmptyOrNull(candidates);
}

DateTime? parseMessageDate(dynamic raw) {
  if (raw == null) return null;
  if (raw is DateTime) return raw.toLocal();
  final text = raw.toString().trim();
  if (text.isEmpty || text == 'null') return null;
  final normalized = text.contains(' ') && !text.contains('T')
      ? '${text.replaceFirst(' ', 'T')}Z'
      : text;
  final parsed = DateTime.tryParse(normalized);
  return parsed?.toLocal();
}

String _twoDigits(int n) => n.toString().padLeft(2, '0');

const _ptMonths = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

String formatMessageDateDivider(DateTime? dt, {DateTime? now}) {
  if (dt == null) return 'Hoje';
  final ref = now ?? DateTime.now();
  final targetDay = DateTime(dt.year, dt.month, dt.day);
  final today = DateTime(ref.year, ref.month, ref.day);
  final diff = today.difference(targetDay).inDays;
  if (diff == 0) return 'Hoje';
  if (diff == 1) return 'Ontem';
  final monthName = _ptMonths[dt.month - 1];
  if (dt.year == ref.year) {
    return '${_twoDigits(dt.day)} de $monthName';
  }
  return '${_twoDigits(dt.day)} de $monthName de ${dt.year}';
}

String formatMessageHourMinute(DateTime? dt, String fallbackTime) {
  if (dt != null) {
    return '${_twoDigits(dt.hour)}:${_twoDigits(dt.minute)}';
  }
  return fallbackTime.isNotEmpty ? fallbackTime : '';
}

String formatMessageFullDateTime(DateTime? dt, String fallbackTime) {
  if (dt != null) {
    return '${_twoDigits(dt.day)}/${_twoDigits(dt.month)}/${dt.year} às ${_twoDigits(dt.hour)}:${_twoDigits(dt.minute)}';
  }
  return fallbackTime;
}

String formatConversationRosterTimestamp(
  DateTime? dt,
  String fallbackTime, {
  DateTime? now,
}) {
  if (dt == null) return fallbackTime;
  final ref = now ?? DateTime.now();
  final targetDay = DateTime(dt.year, dt.month, dt.day);
  final today = DateTime(ref.year, ref.month, ref.day);
  final diff = today.difference(targetDay).inDays;
  if (diff == 0) {
    return '${_twoDigits(dt.hour)}:${_twoDigits(dt.minute)}';
  }
  if (diff == 1) {
    return 'Ontem';
  }
  if (dt.year == ref.year) {
    return '${_twoDigits(dt.day)}/${_twoDigits(dt.month)}';
  }
  final shortYear = (dt.year % 100).toString().padLeft(2, '0');
  return '${_twoDigits(dt.day)}/${_twoDigits(dt.month)}/$shortYear';
}

String formatRelativeTime(DateTime? dt, {DateTime? now}) {
  if (dt == null) return '';
  final ref = now ?? DateTime.now();
  final diff = ref.difference(dt);
  if (diff.inSeconds < 60) {
    return 'Agora';
  }
  if (diff.inMinutes < 60) {
    return 'Há ${diff.inMinutes} min';
  }
  if (diff.inHours < 24) {
    return 'Há ${diff.inHours} h';
  }
  if (diff.inDays == 1) {
    return 'Ontem';
  }
  if (diff.inDays < 7) {
    return 'Há ${diff.inDays} d';
  }
  return '${_twoDigits(dt.day)}/${_twoDigits(dt.month)}';
}
