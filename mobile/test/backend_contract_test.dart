import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'package:learning_allied_arena/services/api_client.dart';
import 'package:learning_allied_arena/services/firebase_config_service.dart';
import 'package:learning_allied_arena/services/firestore_service.dart';
import 'package:learning_allied_arena/services/skills_service.dart';

void main() {
  test('FirebaseWebConfig parses and validates required keys', () {
    final valid = FirebaseWebConfig.fromJson({
      'apiKey': 'test-key',
      'authDomain': 'example.firebaseapp.com',
      'projectId': 'demo-project',
    });
    expect(valid.isValid, isTrue);

    final invalid = FirebaseWebConfig.fromJson({'apiKey': '', 'projectId': ''});
    expect(invalid.isValid, isFalse);
  });

  test('FirestoreService.isProEntitlement respects revocation and expiry', () {
    expect(FirestoreService.isProEntitlement(null), isFalse);
    expect(FirestoreService.isProEntitlement({'plan': 'free'}), isFalse);
    expect(
      FirestoreService.isProEntitlement({'plan': 'pro', 'status': 'revoked'}),
      isFalse,
    );
    expect(
      FirestoreService.isProEntitlement({
        'plan': 'pro',
        'status': 'active',
        'proExpiresAt': '2020-01-01T00:00:00Z',
      }),
      isFalse,
    );
    expect(
      FirestoreService.isProEntitlement({
        'plan': 'pro',
        'status': 'active',
        'proExpiresAt': DateTime.now().toUtc().add(const Duration(days: 30)).toIso8601String(),
      }),
      isTrue,
    );
  });

  test('SkillsService.fallbackCatalog includes all 14 live skill paths', () {
    final ids = SkillsService.fallbackCatalog.paths.map((p) => p.id).toSet();
    expect(ids.contains('javascript-algorithms'), isTrue);
    expect(ids.contains('sql-foundations'), isTrue);
    expect(SkillsService.fallbackCatalog.paths.length, 14);
  });

  test(
    'Live backend contract: /api/firebase-config returns valid config and protected routes enforce 401',
    () async {
      final cfgResp = await http
          .get(Uri.parse('${ApiClient.baseUrl}/api/firebase-config'))
          .timeout(const Duration(seconds: 12));
      expect(cfgResp.statusCode, 200);
      final cfgJson = jsonDecode(cfgResp.body) as Map<String, dynamic>;
      final cfg = FirebaseWebConfig.fromJson(cfgJson);
      expect(cfg.isValid, isTrue);

      final endpoints = [
        () => http.post(
              Uri.parse('${ApiClient.baseUrl}/api/tutor'),
              headers: {'Content-Type': 'application/json'},
              body: jsonEncode({'action': 'catalog'}),
            ),
        () => http.post(
              Uri.parse('${ApiClient.baseUrl}/api/arena'),
              headers: {'Content-Type': 'application/json'},
              body: jsonEncode({'subjectKey': 'jee_physics', 'action': 'init'}),
            ),
        () => http.post(
              Uri.parse('${ApiClient.baseUrl}/api/groq-proxy'),
              headers: {'Content-Type': 'application/json'},
              body: jsonEncode({
                'messages': [
                  {'role': 'user', 'content': 'hi'}
                ]
              }),
            ),
        () => http.get(Uri.parse('${ApiClient.baseUrl}/api/recommendations')),
        () => http.post(Uri.parse('${ApiClient.baseUrl}/api/voice-session')),
      ];

      for (final call in endpoints) {
        final r = await call().timeout(const Duration(seconds: 12));
        expect(r.statusCode, 401);
      }
    },
    skip: !const bool.fromEnvironment('RUN_LIVE_TESTS'),
  );
}
