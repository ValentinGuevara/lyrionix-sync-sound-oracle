# Install Prometheus Adapter to expose custom metrics to HPA
resource "helm_release" "prometheus_adapter" {
  depends_on = [helm_release.prometheus_operator]
  name       = "prometheus-adapter"
  repository = "https://prometheus-community.github.io/helm-charts"
  chart      = "prometheus-adapter"
  version    = "4.1.0"
  namespace  = "monitoring"

  replace = true

  values = [
    file("${path.module}/values/prometheus-adapter-values.yaml")
  ]
}
