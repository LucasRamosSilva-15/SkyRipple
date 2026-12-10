import 'dart:convert';
import 'dart:io';

class AuthApiException implements Exception {
  const AuthApiException(this.message, {this.statusCode});

  final String message;
  final int? statusCode;

  @override
  String toString() => message;
}

class ApiHttpClient {
  const ApiHttpClient({HttpClient? httpClient}) : _externalClient = httpClient;

  final HttpClient? _externalClient;

  static String normalizeBase(String apiUrl) {
    final trimmed = apiUrl.trim();
    return trimmed.endsWith('/')
        ? trimmed.substring(0, trimmed.length - 1)
        : trimmed;
  }

  Future<dynamic> request({
    required String method,
    required String url,
    Map<String, dynamic>? body,
    Map<String, String>? headers,
    String? token,
  }) async {
    final client = _externalClient ?? HttpClient();
    client.connectionTimeout = const Duration(seconds: 15);
    try {
      final uri = Uri.parse(url);
      final request = await client.openUrl(method, uri);
      request.headers.set(HttpHeaders.contentTypeHeader, 'application/json');
      request.headers.set(HttpHeaders.acceptHeader, 'application/json');
      if (headers != null) {
        headers.forEach(request.headers.set);
      }
      if (token != null && token.isNotEmpty) {
        request.headers.set(HttpHeaders.authorizationHeader, 'Bearer $token');
      }
      if (body != null) {
        request.add(utf8.encode(jsonEncode(body)));
      }
      final response = await request.close();
      final rawBody = await utf8.decodeStream(response);
      final dynamic parsed =
          rawBody.trim().isNotEmpty ? jsonDecode(rawBody) : null;
      if (response.statusCode >= 200 && response.statusCode < 300) {
        return parsed;
      }
      final message = parsed is Map<String, dynamic>
          ? (parsed['error']?.toString() ??
              parsed['message']?.toString() ??
              parsed['msg']?.toString() ??
              parsed['error_description']?.toString() ??
              'Erro na requisição (${response.statusCode}).')
          : 'Erro na requisição (${response.statusCode}).';
      throw AuthApiException(message, statusCode: response.statusCode);
    } on AuthApiException {
      rethrow;
    } on SocketException {
      throw const AuthApiException(
        'Não foi possível conectar ao servidor SkyRipple.',
      );
    } on HttpException {
      throw const AuthApiException('Falha de comunicação HTTP.');
    } on FormatException {
      throw const AuthApiException('Resposta inválida do servidor.');
    } finally {
      if (_externalClient == null) {
        client.close();
      }
    }
  }
}
