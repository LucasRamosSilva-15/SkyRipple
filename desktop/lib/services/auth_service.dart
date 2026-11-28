import 'dart:io';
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
    return AuthResult(
      user: SkyRippleUser.fromJson(userRaw),
      token: token,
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
