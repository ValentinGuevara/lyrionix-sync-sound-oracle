# Deploy Redis using kubectl manifest
resource "kubectl_manifest" "redis_deployment" {
  depends_on = [module.eks]
  
  yaml_body = <<-EOT
apiVersion: apps/v1
kind: Deployment
metadata:
  name: redis
  namespace: default
spec:
  replicas: 1
  selector:
    matchLabels:
      app: redis
  template:
    metadata:
      labels:
        app: redis
    spec:
      containers:
      - name: redis
        image: redis:7-alpine
        ports:
        - containerPort: 6379
        resources:
          requests:
            cpu: 100m
            memory: 128Mi
          limits:
            cpu: 200m
            memory: 256Mi
EOT
}

resource "kubectl_manifest" "redis_service" {
  depends_on = [kubectl_manifest.redis_deployment]
  
  yaml_body = <<-EOT
apiVersion: v1
kind: Service
metadata:
  name: redis-master
  namespace: default
spec:
  selector:
    app: redis
  ports:
  - port: 6379
    targetPort: 6379
  type: ClusterIP
EOT
}
