import ExpoModulesCore
import AdServices

public class AppleAdServicesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AppleAdServices")
    AsyncFunction("getAttributionTokenAsync") { () async throws -> String? in
      if #available(iOS 14.3, *) {
        return try AAAttribution.attributionToken()
      }
      return nil
    }
  }
}
