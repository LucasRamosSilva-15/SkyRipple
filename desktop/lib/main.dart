import 'package:material_ui/material_ui.dart';

import 'controllers/session_controller.dart';
import 'screens/auth_screen.dart';
import 'screens/main_shell_screen.dart';
import 'services/auth_service.dart';
import 'services/chat_service.dart';
import 'services/realtime_service.dart';
import 'services/session_store.dart';
import 'theme/skyripple_theme.dart';
import 'widgets/user_avatar.dart';

void main() {
  runApp(const SkyRippleApp());
}

class SkyRippleApp extends StatefulWidget {
  const SkyRippleApp({
    super.key,
    this.authClient,
    this.chatClient,
    this.realtimeClient,
    this.sessionStorage,
  });

  final AuthApiClient? authClient;
  final ChatApiClient? chatClient;
  final RealtimeClient? realtimeClient;
  final SessionStorage? sessionStorage;

  @override
  State<SkyRippleApp> createState() => _SkyRippleAppState();
}

class _SkyRippleAppState extends State<SkyRippleApp> {
  late final ChatApiClient _chatClient;
  late final RealtimeClient _realtimeClient;
  late final SessionController _sessionController;

  @override
  void initState() {
    super.initState();
    _chatClient = widget.chatClient ?? HttpChatApiClient();
    _realtimeClient = widget.realtimeClient ?? SocketIoRealtimeClient();
    _sessionController = SessionController(
      authClient: widget.authClient ?? HttpAuthApiClient(),
      realtimeClient: _realtimeClient,
      storage: widget.sessionStorage ?? FileSessionStorage(),
    );
    _sessionController.restoreSession();
  }

  @override
  void dispose() {
    _sessionController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: _sessionController,
      builder: (_, _) {
        final prefs = _sessionController.preferences;
        final themeData = SkyRippleTheme.buildThemeData(
          isDark: prefs.isDark,
          accent: prefs.accent,
        );
        final theme = themeData.extension<SkyRippleTheme>()!;
        final user = _sessionController.user;

        return MaterialApp(
          title: 'SkyRipple Desktop',
          debugShowCheckedModeBanner: false,
          theme: themeData,
          home: _sessionController.restoring
              ? Scaffold(
                  backgroundColor: theme.stageBackground,
                  body: Center(
                    child: CircularProgressIndicator(color: theme.palette.main),
                  ),
                )
              : (user != null
                  ? MainShellScreen(
                      user: user,
                      token: _sessionController.token,
                      apiUrl: prefs.apiUrl,
                      chatClient: _chatClient,
                      realtimeClient: _realtimeClient,
                      isDark: prefs.isDark,
                      accent: prefs.accent,
                      initialPresence: prefs.presence,
                      initialBio: prefs.bio,
                      onThemeChanged: (value) =>
                          _sessionController.updatePreferences(
                        prefs.copyWith(isDark: value),
                      ),
                      onAccentChanged: (value) =>
                          _sessionController.updatePreferences(
                        prefs.copyWith(accent: value),
                      ),
                      onPresenceChanged: (UserPresence value) =>
                          _sessionController.updatePreferences(
                        prefs.copyWith(presence: value),
                      ),
                      onProfileSaved: _sessionController.handleProfileSaved,
                      onSignOut: _sessionController.signOut,
                      notificationSoundEnabled: prefs.notificationSoundEnabled,
                      onToggleNotificationSound: (enabled) =>
                          _sessionController.updatePreferences(
                        prefs.copyWith(notificationSoundEnabled: enabled),
                      ),
                    )
                  : AuthScreen(
                      authClient: _sessionController.authClient,
                      apiUrl: prefs.apiUrl,
                      onApiUrlChanged: (url) =>
                          _sessionController.updatePreferences(
                        prefs.copyWith(apiUrl: url),
                      ),
                      onAuthenticated: _sessionController.handleAuthenticated,
                      onToggleTheme: () => _sessionController.updatePreferences(
                        prefs.copyWith(isDark: !prefs.isDark),
                      ),
                    )),
        );
      },
    );
  }
}
