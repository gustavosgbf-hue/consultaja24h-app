Pod::Spec.new do |s|
  s.name           = 'ExpoAsaAttribution'
  s.version        = '1.0.0'
  s.summary        = 'Lê o token de atribuição do Apple Ads (AdServices).'
  s.author         = 'ConsultaJa24h'
  s.homepage       = 'https://consultaja24h.com.br'
  s.license        = { :type => 'Proprietary' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'AdServices'
  s.source_files   = '**/*.swift'
end
