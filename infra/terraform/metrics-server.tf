# Install metrics server for HPA to work with resource-based metrics
resource "helm_release" "metrics_server" {
  depends_on = [module.eks]
  name       = "metrics-server"
  repository = "https://kubernetes-sigs.github.io/metrics-server/"
  chart      = "metrics-server"
  version    = "3.12.0"
  namespace  = "kube-system"

  replace = true

  values = [
    file("${path.module}/values/metrics-server-values.yaml")
  ]
}