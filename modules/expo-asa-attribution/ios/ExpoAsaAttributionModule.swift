import ExpoModulesCore
#if canImport(AdServices)
import AdServices
#endif

// Token do Apple Ads (AdServices). Não exige permissão de rastreamento (ATT)
// e não identifica a pessoa: o backend troca o token pela campanha/palavra-chave.
public class ExpoAsaAttributionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoAsaAttribution")

    AsyncFunction("getAttributionTokenAsync") { () -> String? in
      #if canImport(AdServices)
      if #available(iOS 14.3, *) {
        return try? AAAttribution.attributionToken()
      }
      #endif
      return nil
    }
  }
}
