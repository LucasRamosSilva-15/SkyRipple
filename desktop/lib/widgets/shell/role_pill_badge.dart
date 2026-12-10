import 'package:material_ui/material_ui.dart';

class RolePillBadge extends StatelessWidget {
  const RolePillBadge({super.key, required this.role});

  final String role;

  @override
  Widget build(BuildContext context) {
    final isOwner = role == 'Dono';
    final color = isOwner ? const Color(0xFFD97706) : const Color(0xFF7C3AED);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1.5),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.35), width: 1),
      ),
      child: Text(
        role,
        style: TextStyle(
          color: color,
          fontSize: 10.5,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
