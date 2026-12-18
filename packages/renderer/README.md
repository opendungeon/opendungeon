# OpenDungeon Renderer

```mermaid
classDiagram
    Mesh --* "1" Shader
    Scene --* "1" Camera
    Scene --* "*" LightSource
    Scene --* "*" Mesh
    class Scene{
        +draw()
        +setCamera(camera)
        +addLightSource(lightSource)
        +registerMesh(mesh): meshId
        +createMeshInstance(meshId, trs): instanceId
        +meshInstanceTranslate(meshId, instanceId, t)
        +meshInstanceRotate(meshId, instanceId, r)
        +meshInstanceScale(meshId, instanceId, s)
    }
    class Mesh{
    }
    class Shader{
    }
    class LightSource{
    }
    class Camera{
    }
```
