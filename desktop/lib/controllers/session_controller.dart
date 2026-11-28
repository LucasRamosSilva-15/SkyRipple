import 'package:flutter/foundation.dart';

import '../models/user_session.dart';
import '../services/auth_service.dart';
import '../services/realtime_service.dart';
import '../services/session_store.dart';

class SessionController extends ChangeNotifier {
  SessionController({
    required this.authClient,
    required this.realtimeClient,
    required this.storage,
  });

  final AuthApiClient authClient;
  final RealtimeClient realtimeClient;
  final SessionStorage storage;

  DesktopPreferences _preferences = const DesktopPreferences();
  SkyRippleUser? _user;
  String _token = '';
  bool _restoring = true;
  bool _disposed = false;

  DesktopPreferences get preferences => _preferences;
  SkyRippleUser? get user => _user;
  String get token => _token;
  bool get restoring => _restoring;
  bool get isAuthenticated => _user != null;

  void _safeNotify() {
    if (!_disposed) {
      notifyListeners();
    }
  }

  Future<void> restoreSession() async {
    final stored = await storage.load();
    var validUser = stored.user;
    var validToken = stored.token ?? '';
    if (validToken.isNotEmpty) {
      try {
        validUser = await authClient.fetchMe(
          apiUrl: stored.preferences.apiUrl,
          token: validToken,
        );
        await storage.saveSession(token: validToken, user: validUser);
      } on AuthApiException catch (err) {
        if (err.statusCode == 401 || err.statusCode == 403) {
          validUser = null;
          validToken = '';
          await storage.clearAuth();
        }
      }
    } else {
      validUser = null;
    }

    if (_disposed) return;
    _preferences = stored.preferences;
    _user = validUser;
    _token = validToken;
    _restoring = false;
    _safeNotify();
  }

  Future<void> updatePreferences(DesktopPreferences next) async {
    _preferences = next;
    _safeNotify();
    await storage.savePreferences(next);
  }

  Future<void> handleProfileSaved({
    required String name,
    required String bio,
    String? avatarUrl,
  }) async {
    final current = _user;
    if (current != null) {
      final cleanedAvatar =
          (avatarUrl != null && avatarUrl.trim().isNotEmpty)
              ? avatarUrl.trim()
              : current.avatarUrl;
      final updatedUser = current.copyWith(
        name: name,
        avatarUrl: cleanedAvatar,
      );
      _user = updatedUser;
      _safeNotify();
      if (_token.isNotEmpty) {
        await storage.saveSession(token: _token, user: updatedUser);
      }
    }
    await updatePreferences(_preferences.copyWith(bio: bio));
  }

  Future<AuthResult> signInWithGoogle() {
    return authClient.signInWithGoogle(apiUrl: _preferences.apiUrl);
  }

  Future<void> completeOAuthPasswordSetup({
    required AuthResult pendingResult,
    required String password,
    required bool keepSession,
  }) async {
    final updatedUser = await authClient.setPassword(
      apiUrl: _preferences.apiUrl,
      token: pendingResult.token,
      password: password,
    );
    await handleAuthenticated(
      AuthResult(
        user: updatedUser,
        token: pendingResult.token,
        hasPassword: true,
      ),
      keepSession,
    );
  }

  Future<void> handleAuthenticated(AuthResult result, bool keepSession) async {
    if (keepSession) {
      await storage.saveSession(token: result.token, user: result.user);
    } else {
      await storage.clearAuth();
    }
    if (_disposed) return;
    _user = result.user;
    _token = result.token;
    _safeNotify();
  }

  Future<void> signOut() async {
    realtimeClient.dispose();
    await storage.clearAuth();
    if (_disposed) return;
    _user = null;
    _token = '';
    _safeNotify();
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
