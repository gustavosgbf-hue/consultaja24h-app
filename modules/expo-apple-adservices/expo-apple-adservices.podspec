Pod::Spec.new do |s|
  s.name = 'expo-apple-adservices'
  s.version = '1.0.0'
  s.summary = 'Apple AdServices attribution token for ConsultaJa24h'
  s.description = 'Fetches the privacy-preserving Apple Search Ads attribution token.'
  s.author = 'ConsultaJa24h'
  s.homepage = 'https://consultaja24h.com.br'
  s.license = { :type => 'MIT' }
  s.platforms = { :ios => '14.3' }
  s.source = { :git => 'https://example.invalid/ExpoAppleAdServices.git', :tag => s.version }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = 'ios/**/*.{h,m,mm,swift}'
  s.swift_version = '5.9'
end
