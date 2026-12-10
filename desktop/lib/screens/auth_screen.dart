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
  bool _googleLoading = false;
  String? _errorMessage;
  AuthResult? _pendingOAuthResult;
  String _oauthPasswordDraft = '';

  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _oauthPasswordController = TextEditingController();

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _oauthPasswordController.dispose();
    super.dispose();
  }

  Future<void> _signInWithGoogle() async {
    if (_loading || _googleLoading) return;
    setState(() {
      _googleLoading = true;
      _errorMessage = null;
    });
    try {
      final result = await widget.authClient.signInWithGoogle(
        apiUrl: widget.apiUrl,
      );
      if (!mounted) return;
      if (result.hasPassword) {
        widget.onAuthenticated(result, _keepSession);
      } else {
        _oauthPasswordController.clear();
        setState(() {
          _pendingOAuthResult = result;
          _oauthPasswordDraft = '';
        });
      }
    } on AuthApiException catch (err) {
      if (!mounted) return;
      setState(() => _errorMessage = err.message);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _errorMessage = 'Não foi possível concluir o login com Google.',
      );
    } finally {
      if (mounted) {
        setState(() => _googleLoading = false);
      }
    }
  }

  Future<void> _submitOAuthPassword() async {
    final pending = _pendingOAuthResult;
    if (pending == null || _loading) return;
    final password = _oauthPasswordController.text.trim();
    if (password.length < 6) {
      setState(
        () => _errorMessage = 'A senha deve ter pelo menos 6 caracteres.',
      );
      return;
    }
    setState(() {
      _loading = true;
      _errorMessage = null;
    });
    try {
      final updatedUser = await widget.authClient.setPassword(
        apiUrl: widget.apiUrl,
        token: pending.token,
        password: password,
      );
      if (!mounted) return;
      widget.onAuthenticated(
        AuthResult(
          user: updatedUser,
          token: pending.token,
          hasPassword: true,
        ),
        _keepSession,
      );
    } on AuthApiException catch (err) {
      if (!mounted) return;
      setState(() => _errorMessage = err.message);
    } catch (_) {
      if (!mounted) return;
      setState(() => _errorMessage = 'Não foi possível salvar a senha.');
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  int _passwordStrengthScore(String value) {
    if (value.isEmpty) return 0;
    var score = 1;
    if (value.length >= 6) score++;
    if (value.length >= 8 && RegExp(r'[A-Z]').hasMatch(value)) score++;
    if (RegExp(r'[0-9]').hasMatch(value) &&
        RegExp(r'[^A-Za-z0-9]').hasMatch(value)) {
      score++;
    }
    return score.clamp(1, 4);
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
                    if (_pendingOAuthResult != null) ...[
                      Text(
                        'Definir senha da conta',
                        style: TextStyle(
                          color: theme.textPrimary,
                          fontSize: 26,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.5,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Sua conta Google foi vinculada. Crie uma senha para entrar também por e-mail.',
                        style: TextStyle(
                          color: theme.textMuted,
                          fontSize: 13,
                        ),
                      ),
                      const SizedBox(height: 14),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 10,
                        ),
                        decoration: BoxDecoration(
                          color: theme.wellTop,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: theme.wellBorder),
                        ),
                        child: Row(
                          children: [
                            const GoogleLogoIcon(size: 16),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                _pendingOAuthResult!.user.email,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  color: theme.textPrimary,
                                  fontSize: 13,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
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
                      _FieldLabel(label: 'Nova senha', theme: theme),
                      const SizedBox(height: 6),
                      WellInput(
                        controller: _oauthPasswordController,
                        hintText: 'Mínimo de 6 caracteres',
                        leadingIcon: Icons.lock_outline_rounded,
                        obscureText: true,
                        enableObscureToggle: true,
                        onChanged: (v) =>
                            setState(() => _oauthPasswordDraft = v),
                        onSubmitted: (_) =>
                            _loading ? null : _submitOAuthPassword(),
                      ),
                      const SizedBox(height: 10),
                      Builder(
                        builder: (context) {
                          final score = _passwordStrengthScore(
                            _oauthPasswordDraft,
                          );
                          final Color barColor;
                          final String label;
                          if (score <= 1) {
                            barColor = theme.busyRed;
                            label = _oauthPasswordDraft.isEmpty
                                ? 'Digite uma senha'
                                : 'Fraca';
                          } else if (score == 2) {
                            barColor = theme.awayAmber;
                            label = 'Média';
                          } else if (score == 3) {
                            barColor = theme.palette.main;
                            label = 'Boa';
                          } else {
                            barColor = theme.onlineGreen;
                            label = 'Forte';
                          }
                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  for (var i = 0; i < 4; i++) ...[
                                    Expanded(
                                      child: Container(
                                        height: 5,
                                        decoration: BoxDecoration(
                                          color: i < score
                                              ? barColor
                                              : theme.borderSubtle,
                                          borderRadius:
                                              BorderRadius.circular(999),
                                        ),
                                      ),
                                    ),
                                    if (i < 3) const SizedBox(width: 6),
                                  ],
                                ],
                              ),
                              const SizedBox(height: 6),
                              Text(
                                'Força da senha: $label',
                                style: TextStyle(
                                  color: score == 0
                                      ? theme.textMuted
                                      : barColor,
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          );
                        },
                      ),
                      const SizedBox(height: 18),
                      AeroButton(
                        label: _loading
                            ? 'Salvando...'
                            : 'Salvar Senha e Continuar',
                        expanded: true,
                        onPressed: _loading ? null : _submitOAuthPassword,
                      ),
                      const SizedBox(height: 10),
                      Center(
                        child: TextButton(
                          onPressed: _loading
                              ? null
                              : () => setState(() {
                                    _pendingOAuthResult = null;
                                    _errorMessage = null;
                                    _oauthPasswordDraft = '';
                                    _oauthPasswordController.clear();
                                  }),
                          child: Text(
                            'Voltar para o login',
                            style: TextStyle(
                              color: theme.textMuted,
                              fontSize: 12.5,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ),
                    ] else ...[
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
                      label: _googleLoading
                          ? 'Conectando com Google...'
                          : 'Continuar com a Google',
                      variant: AeroButtonVariant.secondary,
                      expanded: true,
                      leading: const GoogleLogoIcon(size: 17),
                      onPressed:
                          (_loading || _googleLoading) ? null : _signInWithGoogle,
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
