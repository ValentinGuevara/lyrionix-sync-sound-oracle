resource "helm_release" "websocket_server" {
  depends_on = [module.eks]
  name       = "websocket-server"
  chart      = "../websocket-server"
  version    = "0.1.0"

  replace = true
  namespace = "default"

  values = [
    file("${path.module}/../websocket-server/values.yaml")
  ]
}

# Apply ServiceMonitor for Prometheus scraping
resource "kubectl_manifest" "websocket_servicemonitor" {
  depends_on = [helm_release.websocket_server, helm_release.prometheus_operator]
  
  yaml_body = file("${path.module}/../websocket-server/templates/servicemonitor.yaml")
}

# Apply HPA for autoscaling
resource "kubectl_manifest" "websocket_hpa" {
  depends_on = [helm_release.websocket_server]
  
  yaml_body = file("${path.module}/../websocket-server/templates/hpa.yaml")
}
