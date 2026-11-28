import 'package:material_ui/material_ui.dart';
import '../models/user_session.dart';
import '../services/auth_service.dart';
import '../theme/skyripple_theme.dart';
import '../widgets/aero_button.dart';
import '../widgets/auth/server_url_dialog.dart';
import '../widgets/auth/sky_hero_panel.dart';
import '../widgets/well_input.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({
    super.key,
    required this.authClient,
    required this.apiUrl,
    required this.onApiUrlChanged,
    required this.onAuthenticated,
    required this.onToggleTheme,
  });

  final AuthApiClient authClient;
  final String apiUrl;
  final ValueChanged<String> onApiUrlChanged;
  final void Function(AuthResult result, bool keepSession) onAuthenticated;
  final VoidCallback onToggleTheme;

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  bool _isRegister = false;
  bool _keepSession = true;
  bool _loading = false;
  String? _errorMessage;

  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final name = _nameController.text.trim();
    final email = _emailController.text.trim();
    final password = _passwordController.text;

    if (_isRegister && name.isEmpty) {
      setState(() => _errorMessage = 'Informe seu nome de exibição.');
      return;
    }
    if (email.isEmpty || password.isEmpty) {
      setState(() => _errorMessage = 'Preencha e-mail e senha.');
      return;
    }

    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final result = _isRegister
          ? await widget.authClient.register(
              apiUrl: widget.apiUrl,
              name: name,
              email: email,
              password: password,
            )
          : await widget.authClient.login(
              apiUrl: widget.apiUrl,
              email: email,
              password: password,
            );
      if (!mounted) {
        return;
      }
      widget.onAuthenticated(result, _keepSession);
    } on AuthApiException catch (err) {
      if (!mounted) {
        return;
      }
      setState(() => _errorMessage = err.message);
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _editServerUrl() async {
    await showDialog<void>(
      context: context,
      builder: (_) => ServerUrlDialog(
        initialUrl: widget.apiUrl,
        onSave: widget.onApiUrlChanged,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = SkyRippleTheme.of(context);
    final width = MediaQuery.sizeOf(context).width;
    final showHero = width >= 880;

    return Scaffold(
      body: Row(
        children: [
          if (showHero)
            const Expanded(
              flex: 5,
              child: SkyHeroPanel(),
            ),
          Expanded(
            flex: 6,
            child: Container(
              color: theme.stageBackground,
              alignment: Alignment.center,
              padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      _isRegister ? 'Criar sua conta' : 'Bem-vindo de volta',
                      style: TextStyle(
                        color: theme.textPrimary,
                        fontSize: 28,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.5,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      _isRegister
                          ? 'Configure seu acesso no SkyRipple Desktop.'
                          : 'Entre para continuar suas conversas.',
                      style: TextStyle(
                        color: theme.textMuted,
                        fontSize: 13.5,
                      ),
                    ),
                    const SizedBox(height: 20),
                    if (_errorMessage != null) ...[
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 10,
                        ),
                        decoration: BoxDecoration(
                          color: theme.busyRed.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                            color: theme.busyRed.withValues(alpha: 0.45),
                          ),
                        ),
                        child: Row(
                          children: [
                            Icon(
                              Icons.error_outline_rounded,
                              size: 16,
                              color: theme.busyRed,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                _errorMessage!,
                                style: TextStyle(
                                  color: theme.busyRed,
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 14),
                    ],
                    if (_isRegister) ...[
                      _FieldLabel(label: 'Nome de exibição', theme: theme),
                      const SizedBox(height: 6),
                      WellInput(
                        controller: _nameController,
                        hintText: 'Lucas Ramos',
                        leadingIcon: Icons.person_outline_rounded,
                      ),
                      const SizedBox(height: 14),
                    ],
                    _FieldLabel(label: 'E-mail', theme: theme),
                    const SizedBox(height: 6),
                    WellInput(
                      controller: _emailController,
                      hintText: 'seu@email.com',
                      leadingIcon: Icons.mail_outline_rounded,
                    ),
                    const SizedBox(height: 14),
                    _FieldLabel(label: 'Senha', theme: theme),
                    const SizedBox(height: 6),
                    WellInput(
                      controller: _passwordController,
                      hintText: '••••••••••••',
                      leadingIcon: Icons.lock_outline_rounded,
                      obscureText: true,
                      enableObscureToggle: true,
                      onSubmitted: (_) => _loading ? null : _submit(),
                    ),
                    const SizedBox(height: 12),
                    if (!_isRegister)
                      SizedBox(
                        width: double.infinity,
                        child: Wrap(
                          alignment: WrapAlignment.spaceBetween,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: 8,
                          runSpacing: 6,
                          children: [
                            InkWell(
                              onTap: () => setState(
                                () => _keepSession = !_keepSession,
                              ),
                              borderRadius: BorderRadius.circular(6),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: Checkbox(
                                      value: _keepSession,
                                      onChanged: (v) => setState(
                                        () => _keepSession = v ?? true,
                                      ),
                                      materialTapTargetSize:
                                          MaterialTapTargetSize.shrinkWrap,
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Text(
                                    'Manter sessão ativa',
                                    style: TextStyle(
                                      color: theme.textSecondary,
                                      fontSize: 12.5,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            TextButton(
                              onPressed: () {},
                              child: Text(
                                'Esqueceu a senha?',
                                style: TextStyle(
                                  color: theme.palette.main,
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    const SizedBox(height: 16),
                    AeroButton(
                      label: _loading
                          ? 'Conectando...'
                          : (_isRegister
                              ? 'Criar conta no SkyRipple'
                              : 'Entrar no SkyRipple'),
                      expanded: true,
                      onPressed: _loading ? null : _submit,
                    ),
                    const SizedBox(height: 16),
                    Row(
                      children: [
                        Expanded(child: Divider(color: theme.borderSubtle)),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          child: Text(
                            'ou',
                            style: TextStyle(
                              color: theme.textMuted,
                              fontSize: 12,
                            ),
                          ),
                        ),
                        Expanded(child: Divider(color: theme.borderSubtle)),
                      ],
                    ),
                    const SizedBox(height: 16),
                    AeroButton(
                      label: 'Continuar com a Google',
                      variant: AeroButtonVariant.secondary,
                      expanded: true,
                      leading: const GoogleLogoIcon(size: 17),
                      onPressed: _loading
                          ? null
                          : () => setState(
                                () => _errorMessage =
                                    'Autenticação com Google disponível em breve neste cliente.',
                              ),
                    ),
                    const SizedBox(height: 20),
                    SizedBox(
                      width: double.infinity,
                      child: Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 8,
                        runSpacing: 6,
                        children: [
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                _isRegister
                                    ? 'Já possui conta? '
                                    : 'Ainda não tem conta? ',
                                style: TextStyle(
                                  color: theme.textMuted,
                                  fontSize: 12.5,
                                ),
                              ),
                              GestureDetector(
                                onTap: () => setState(() {
                                  _isRegister = !_isRegister;
                                  _errorMessage = null;
                                }),
                                child: MouseRegion(
                                  cursor: SystemMouseCursors.click,
                                  child: Text(
                                    _isRegister ? 'Entrar' : 'Criar conta',
                                    style: TextStyle(
                                      color: theme.palette.main,
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              InkWell(
                                onTap: widget.onToggleTheme,
                                borderRadius: BorderRadius.circular(8),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 4,
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(
                                        theme.isDark
                                            ? Icons.dark_mode_rounded
                                            : Icons.light_mode_rounded,
                                        size: 14,
                                        color: theme.textMuted,
                                      ),
                                      const SizedBox(width: 5),
                                      Text(
                                        theme.isDark
                                            ? 'Tema escuro'
                                            : 'Tema claro',
                                        style: TextStyle(
                                          color: theme.textMuted,
                                          fontSize: 12,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                              InkWell(
                                onTap: _editServerUrl,
                                borderRadius: BorderRadius.circular(8),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 4,
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(
                                        Icons.dns_outlined,
                                        size: 14,
                                        color: theme.textMuted,
                                      ),
                                      const SizedBox(width: 4),
                                      Text(
                                        'Servidor',
                                        style: TextStyle(
                                          color: theme.textMuted,
                                          fontSize: 12,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _FieldLabel extends StatelessWidget {
  const _FieldLabel({required this.label, required this.theme});

  final String label;
  final SkyRippleTheme theme;

  @override
  Widget build(BuildContext context) {
    return Text(
      label,
      style: TextStyle(
        color: theme.textPrimary,
        fontSize: 12.5,
        fontWeight: FontWeight.w600,
      ),
    );
  }
}
