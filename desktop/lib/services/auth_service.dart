import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:pointycastle/digests/sha256.dart';

import '../models/user_session.dart';
import 'api_http_client.dart';

export 'api_http_client.dart' show AuthApiException;

abstract class AuthApiClient {
  Future<AuthResult> login({
    required String apiUrl,
    required String email,
    required String password,
  });

  Future<AuthResult> register({
    required String apiUrl,
    required String name,
    required String email,
    required String password,
  });

  Future<AuthResult> signInWithGoogle({
    required String apiUrl,
  });

  Future<SkyRippleUser> setPassword({
    required String apiUrl,
    required String token,
    required String password,
  });

  Future<SkyRippleUser> fetchMe({
    required String apiUrl,
    required String token,
  });
}

class HttpAuthApiClient implements AuthApiClient {
  HttpAuthApiClient({HttpClient? httpClient})
      : _http = ApiHttpClient(httpClient: httpClient);

  static const String _supabaseUrl = String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: 'https://qwdfrjsbljrnujskknqv.supabase.co',
  );

  static const String _supabaseAnonKey = String.fromEnvironment(
    'SUPABASE_ANON_KEY',
    defaultValue: 'sb_publishable_bAA4cyt55miKJ3ZGdCd_Sg__FiUEead',
  );

  final ApiHttpClient _http;

  @override
  Future<AuthResult> login({
    required String apiUrl,
    required String email,
    required String password,
  }) async {
    final cleanEmail = email.trim();
    final cleanPassword = password.trim();
    try {
      final data = await _requestJson(
        method: 'POST',
        url: '${_normalizeBase(apiUrl)}/auth/login',
        body: {
          'email': cleanEmail,
          'password': cleanPassword,
        },
      );
      return _parseAuthResult(data);
    } on AuthApiException catch (loginErr) {
      final isInvalidCreds =
          loginErr.statusCode == 401 ||
          loginErr.message.toLowerCase().contains('credenciais');
      if (!isInvalidCreds) {
        rethrow;
      }
      final fallbackResult = await _loginViaSupabaseFallback(
        apiUrl: apiUrl,
        email: cleanEmail,
        password: cleanPassword,
      );
      if (fallbackResult != null) {
        return fallbackResult;
      }
      rethrow;
    }
  }

  Future<AuthResult?> _loginViaSupabaseFallback({
    required String apiUrl,
    required String email,
    required String password,
  }) async {
    try {
      final supaData = await _requestJson(
        method: 'POST',
        url: '$_supabaseUrl/auth/v1/token?grant_type=password',
        headers: {'apikey': _supabaseAnonKey},
        body: {
          'email': email,
          'password': password,
        },
      );

      final supaUser = supaData['user'];
      final metadata = supaUser is Map<String, dynamic> &&
              supaUser['user_metadata'] is Map<String, dynamic>
          ? supaUser['user_metadata'] as Map<String, dynamic>
          : <String, dynamic>{};

      final displayName =
          metadata['full_name']?.toString() ??
          metadata['name']?.toString() ??
          email.split('@').first;
      final avatarUrl =
          metadata['avatar_url']?.toString() ??
          metadata['picture']?.toString();

      try {
        return await register(
          apiUrl: apiUrl,
          name: displayName,
          email: email,
          password: password,
        );
      } catch (_) {
        final synced = await _requestJson(
          method: 'POST',
          url: '${_normalizeBase(apiUrl)}/auth/oauth-sync',
          body: {
            'email': email,
            'name': displayName,
            'avatar_url': ?avatarUrl,
          },
        );
        return _parseAuthResult(synced);
      }
    } catch (_) {
      return null;
    }
  }

  @override
  Future<AuthResult> register({
    required String apiUrl,
    required String name,
    required String email,
    required String password,
  }) async {
    final data = await _requestJson(
      method: 'POST',
      url: '${_normalizeBase(apiUrl)}/auth/register',
      body: {
        'name': name.trim(),
        'email': email.trim(),
        'password': password.trim(),
      },
    );
    return _parseAuthResult(data);
  }

  String _generateCodeVerifier() {
    final rng = Random.secure();
    final bytes = Uint8List.fromList(
      List<int>.generate(32, (_) => rng.nextInt(256)),
    );
    return base64Url.encode(bytes).replaceAll('=', '');
  }

  String _codeChallengeS256(String verifier) {
    final digest = SHA256Digest().process(
      Uint8List.fromList(utf8.encode(verifier)),
    );
    return base64Url.encode(digest).replaceAll('=', '');
  }

  Future<void> _openSystemBrowser(String url) async {
    try {
      if (Platform.isLinux) {
        await Process.start('xdg-open', [url]);
      } else if (Platform.isWindows) {
        await Process.start('cmd', ['/c', 'start', '', url]);
      } else if (Platform.isMacOS) {
        await Process.start('open', [url]);
      } else {
        throw const AuthApiException(
          'Plataforma sem suporte para abertura automática do navegador.',
        );
      }
    } on AuthApiException {
      rethrow;
    } catch (_) {
      throw const AuthApiException(
        'Não foi possível abrir o navegador para autenticação com Google.',
      );
    }
  }

  String _oauthHtmlPage({
    required String title,
    required String message,
    String script = '',
  }) {
    return '<!DOCTYPE html><html><head><meta charset="utf-8">'
        '<title>$title</title>'
        '<style>body{font-family:system-ui,-apple-system,sans-serif;background:#f4f7fb;'
        'color:#0f172a;display:flex;align-items:center;justify-content:center;'
        'min-height:100vh;margin:0}.card{background:#fff;padding:32px 36px;'
        'border-radius:16px;box-shadow:0 12px 32px rgba(15,23,42,.08);'
        'max-width:420px;text-align:center}h1{font-size:20px;margin:0 0 8px}'
        'p{font-size:14px;color:#475569;margin:0}</style></head>'
        '<body><div class="card"><h1 id="t">$title</h1>'
        '<p id="m">$message</p></div>$script</body></html>';
  }

  @override
  Future<AuthResult> signInWithGoogle({
    required String apiUrl,
  }) async {
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    final redirectUri = 'http://127.0.0.1:${server.port}/callback';
    final verifier = _generateCodeVerifier();
    final challenge = _codeChallengeS256(verifier);

    final authUrl = Uri.parse('$_supabaseUrl/auth/v1/authorize').replace(
      queryParameters: {
        'provider': 'google',
        'redirect_to': redirectUri,
        'code_challenge': challenge,
        'code_challenge_method': 's256',
      },
    );

    final completer = Completer<Map<String, String>>();
    late final StreamSubscription<HttpRequest> subscription;

    subscription = server.listen((request) async {
      final path = request.uri.path;
      final params = request.uri.queryParameters;

      if (path == '/callback') {
        final error = params['error_description'] ?? params['error'];
        if (error != null && error.isNotEmpty) {
          request.response
            ..statusCode = HttpStatus.ok
            ..headers.contentType = ContentType.html
            ..write(
              _oauthHtmlPage(
                title: 'Autenticação cancelada',
                message: 'Você pode fechar esta aba e tentar novamente.',
              ),
            );
          await request.response.close();
          if (!completer.isCompleted) {
            completer.completeError(AuthApiException(error));
          }
          return;
        }

        final code = params['code'];
        if (code != null && code.isNotEmpty) {
          request.response
            ..statusCode = HttpStatus.ok
            ..headers.contentType = ContentType.html
            ..write(
              _oauthHtmlPage(
                title: 'Login concluído!',
                message: 'Pode fechar esta aba e voltar ao SkyRipple.',
              ),
            );
          await request.response.close();
          if (!completer.isCompleted) {
            completer.complete({'code': code});
          }
          return;
        }

        const script = '<script>'
            '(function(){'
            'var h=new URLSearchParams(window.location.hash.replace(/^#/,""));'
            'var t=h.get("access_token");'
            'var e=h.get("error_description")||h.get("error");'
            'if(t){fetch("/token?access_token="+encodeURIComponent(t)).then(function(){'
            'document.getElementById("t").textContent="Login concluído!";'
            'document.getElementById("m").textContent="Pode fechar esta aba e voltar ao SkyRipple.";'
            '});}'
            'else if(e){fetch("/token?error="+encodeURIComponent(e));'
            'document.getElementById("t").textContent="Falha no login";'
            'document.getElementById("m").textContent=e;}'
            '})();'
            '</script>';
        request.response
          ..statusCode = HttpStatus.ok
          ..headers.contentType = ContentType.html
          ..write(
            _oauthHtmlPage(
              title: 'Concluindo login...',
              message: 'Aguarde um instante enquanto sincronizamos sua conta.',
              script: script,
            ),
          );
        await request.response.close();
        return;
      }

      if (path == '/token') {
        final accessToken = params['access_token'];
        final error = params['error'];
        request.response
          ..statusCode = HttpStatus.ok
          ..headers.contentType = ContentType.text
          ..write('ok');
        await request.response.close();
        if (!completer.isCompleted) {
          if (accessToken != null && accessToken.isNotEmpty) {
            completer.complete({'access_token': accessToken});
          } else {
            completer.completeError(
              AuthApiException(error ?? 'Token OAuth não recebido.'),
            );
          }
        }
        return;
      }

      request.response.statusCode = HttpStatus.notFound;
      await request.response.close();
    });

    try {
      await _openSystemBrowser(authUrl.toString());
      final callbackResult = await completer.future.timeout(
        const Duration(minutes: 3),
        onTimeout: () => throw const AuthApiException(
          'Tempo limite atingido aguardando autenticação com o Google.',
        ),
      );

      String accessToken = callbackResult['access_token'] ?? '';
      Map<String, dynamic>? supaUser;

      final code = callbackResult['code'];
      if (accessToken.isEmpty && code != null && code.isNotEmpty) {
        final tokenData = await _requestJson(
          method: 'POST',
          url: '$_supabaseUrl/auth/v1/token?grant_type=pkce',
          headers: {'apikey': _supabaseAnonKey},
          body: {
            'auth_code': code,
            'code_verifier': verifier,
          },
        );
        accessToken = tokenData['access_token']?.toString() ?? '';
        if (tokenData['user'] is Map<String, dynamic>) {
          supaUser = tokenData['user'] as Map<String, dynamic>;
        }
      }

      if (accessToken.isEmpty) {
        throw const AuthApiException('Falha ao obter sessão do Google.');
      }

      supaUser ??= await _requestJson(
        method: 'GET',
        url: '$_supabaseUrl/auth/v1/user',
        headers: {
          'apikey': _supabaseAnonKey,
          'Authorization': 'Bearer $accessToken',
        },
      );

      final email = supaUser['email']?.toString().trim() ?? '';
      if (email.isEmpty) {
        throw const AuthApiException(
          'Não foi possível obter o e-mail da conta Google.',
        );
      }

      final metadata = supaUser['user_metadata'] is Map<String, dynamic>
          ? supaUser['user_metadata'] as Map<String, dynamic>
          : <String, dynamic>{};

      final displayName =
          metadata['full_name']?.toString() ??
          metadata['name']?.toString() ??
          email.split('@').first;
      final avatarUrl =
          metadata['avatar_url']?.toString() ??
          metadata['picture']?.toString();

      final synced = await _requestJson(
        method: 'POST',
        url: '${_normalizeBase(apiUrl)}/auth/oauth-sync',
        body: {
          'email': email,
          'name': displayName,
          'avatar_url': ?avatarUrl,
        },
      );
      return _parseAuthResult(synced);
    } finally {
      await subscription.cancel();
      await server.close(force: true);
    }
  }

  @override
  Future<SkyRippleUser> setPassword({
    required String apiUrl,
    required String token,
    required String password,
  }) async {
    final data = await _requestJson(
      method: 'POST',
      url: '${_normalizeBase(apiUrl)}/auth/set-password',
      token: token,
      body: {'password': password.trim()},
    );
    final rawUser = data['user'] is Map<String, dynamic>
        ? data['user'] as Map<String, dynamic>
        : data;
    return SkyRippleUser.fromJson(rawUser).copyWith(hasPassword: true);
  }

  @override
  Future<SkyRippleUser> fetchMe({
    required String apiUrl,
    required String token,
  }) async {
    final data = await _requestJson(
      method: 'GET',
      url: '${_normalizeBase(apiUrl)}/auth/me',
      token: token,
    );
    final rawUser = data['user'] is Map<String, dynamic>
        ? data['user'] as Map<String, dynamic>
        : data;
    return SkyRippleUser.fromJson(rawUser);
  }

  String _normalizeBase(String apiUrl) => ApiHttpClient.normalizeBase(apiUrl);

  AuthResult _parseAuthResult(Map<String, dynamic> data) {
    final token = data['token']?.toString() ?? '';
    final userRaw = data['user'];
    if (token.isEmpty || userRaw is! Map<String, dynamic>) {
      throw const AuthApiException('Resposta de autenticação inválida.');
    }
    final user = SkyRippleUser.fromJson(userRaw);
    return AuthResult(
      user: user,
      token: token,
      hasPassword: user.hasPassword,
    );
  }

  Future<Map<String, dynamic>> _requestJson({
    required String method,
    required String url,
    Map<String, dynamic>? body,
    Map<String, String>? headers,
    String? token,
  }) async {
    final decoded = await _http.request(
      method: method,
      url: url,
      body: body,
      headers: headers,
      token: token,
    );
    return decoded is Map<String, dynamic> ? decoded : <String, dynamic>{};
  }
}
