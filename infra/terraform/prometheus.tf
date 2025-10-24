provider "helm" {
  kubernetes = {
    config_path = "~/.kube/config"
  }
}

data "aws_eks_cluster_auth" "main" {
 name = module.eks.cluster_name
}

resource "helm_release" "prometheus_operator" {
  depends_on = [module.eks]
  name       = "kube-prometheus-stack"
  repository = "https://prometheus-community.github.io/helm-charts"
  chart      = "kube-prometheus-stack"
  namespace  = "monitoring"
  version    = "61.7.0"

  create_namespace = true

  values = [
    file("${path.module}/values/prometheus-values.yaml")
  ]
}