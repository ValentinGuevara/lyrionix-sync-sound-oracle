# provider "helm" {
#   kubernetes = {
#     config_path = "~/.kube/config"
#   }
# }

# data "aws_eks_cluster_auth" "main" {
#  name = module.eks.cluster_name
# }

# resource "helm_release" "argocd" {
#  depends_on = [module.eks]
#  name       = "argocd"
#  repository = "https://argoproj.github.io/argo-helm"
#  chart      = "argo-cd"
#  version    = "4.5.2"

#  replace = true
#  namespace = "argocd"

#  create_namespace = true

#  values = [
#    file("${path.module}/values/argocd-values.yaml")
#  ]
# }


# data "kubernetes_service" "argocd_server" {
#  metadata {
#    name      = "argocd-server"
#    namespace = helm_release.argocd.namespace
#  }
# }