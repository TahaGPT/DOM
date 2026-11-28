import ExpoModulesCore

public class AutoDialModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AutoDial")

    Function("isAvailable") {
      return false
    }

    AsyncFunction("placeCall") { (_: String) -> String in
      return "unavailable"
    }
  }
}

